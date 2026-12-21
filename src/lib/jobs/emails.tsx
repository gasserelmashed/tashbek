import "server-only";
import { adminClient } from "../supabase/admin";
import { cairoToday, daysBetween } from "../matching/filters";
import { sendEmail } from "../email/send";
import { DeadlineReminderEmail, DigestEmail, IntrosEmail, WelcomeEmail, type DigestItem } from "../email/templates";
import { getSectors, sectorName } from "../data";
import { reasonLines, type IntroReason } from "../intros";
import type { Actor } from "../social";
import { formatDate, getT, type Locale } from "../i18n";
import { SITE_URL } from "../supabase/env";
import type { Company, Match, Opportunity } from "../types";

type Profile = {
  id: string; email: string | null; locale: Locale; notify_weekly_digest: boolean; notify_deadline_reminders: boolean;
  marketing_unsubscribed_at: string | null; is_seed: boolean;
};

const title = (o: Opportunity, locale: Locale) => (locale === "en" ? o.title_en || o.title_ar : o.title_ar);

export async function sendWelcome(userId: string) {
  const db = adminClient();
  const { data: prof } = await db.from("profiles").select("id,email,locale").eq("id", userId).single();
  const { data: company } = await db.from("companies").select("company_name,contact_email").eq("owner_id", userId).single();
  if (!prof?.email || !company) return { skipped: true };
  const locale = prof.locale as Locale;
  const t = getT(locale);
  return sendEmail({
    userId, to: company.contact_email || prof.email, template: "welcome",
    subject: t("email.welcome.subject", { company: company.company_name }),
    build: (links) => <WelcomeEmail locale={locale} companyName={company.company_name} {...links} />,
  });
}

/**
 * Weekly digest, Sunday 09:00 Cairo. Never sends an empty digest: a founder with nothing new
 * this week gets nothing.
 */
export async function sendWeeklyDigest() {
  const db = adminClient();
  const today = cairoToday();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data: companies } = await db.from("companies").select("*").eq("status", "active");
  const stats = { sent: 0, skippedEmpty: 0, capped: 0, other: 0 };

  for (const company of (companies ?? []) as Company[]) {
    const { data: prof } = await db.from("profiles").select("*").eq("id", company.owner_id).single<Profile>();
    if (!prof || !prof.notify_weekly_digest || prof.marketing_unsubscribed_at || !company.consent_opportunity_emails) continue;
    const locale = prof.locale;
    const t = getT(locale);

    const { data: matchRows } = await db.from("matches").select("*, opportunity:opportunities(*)")
      .eq("company_id", company.id).eq("kind", "opportunity").eq("passed_gate", true)
      .in("state", ["sent", "viewed", "saved"]).gte("created_at", weekAgo)
      .order("ai_score", { ascending: false }).order("created_at", { ascending: false });
    const live = ((matchRows ?? []) as (Match & { opportunity: Opportunity })[])
      .filter((m) => m.opportunity?.status === "published" && m.opportunity.deadline >= today);
    const toItem = (o: Opportunity, reason: string): DigestItem => ({
      title: title(o, locale), type: t(`enums.opportunity_type.${o.type}`), reason, deadline: o.deadline,
      daysLeft: daysBetween(today, o.deadline), url: `${SITE_URL}/${locale}/opportunities/${o.slug}`,
    });
    const matches = live.slice(0, 5).map((m) => toItem(m.opportunity, (locale === "en" ? m.ai_reason_en : m.ai_reason_ar) ?? ""));

    const { data: savedRows } = await db.from("saved_opportunities").select("opportunity:opportunities(*)").eq("company_id", company.id);
    const closingSaved = ((savedRows ?? []) as unknown as { opportunity: Opportunity }[])
      .map((s) => s.opportunity)
      .filter((o) => o && o.status === "published" && daysBetween(today, o.deadline) >= 0 && daysBetween(today, o.deadline) <= 14)
      .map((o) => toItem(o, ""));

    const { data: companyMatch } = await db.from("matches").select("*").eq("kind", "company").not("sent_at", "is", null)
      .gte("sent_at", weekAgo).or(`company_id.eq.${company.id},other_company_id.eq.${company.id}`).limit(1).maybeSingle<Match>();
    let cm: { name: string; suggestion: string; url: string } | null = null;
    if (companyMatch) {
      const otherId = companyMatch.company_id === company.id ? companyMatch.other_company_id : companyMatch.company_id;
      const { data: other } = await db.from("companies").select("company_name").eq("id", otherId).maybeSingle();
      if (other) cm = { name: other.company_name, suggestion: (locale === "en" ? companyMatch.ai_reason_en : companyMatch.ai_suggestion_ar) ?? "", url: `${SITE_URL}/${locale}/matches?tab=companies` };
    }

    if (!matches.length && !closingSaved.length && !cm) {
      stats.skippedEmpty++;
      continue;
    }

    const lead = matches[0] ?? closingSaved[0];
    const subject = lead
      ? t("email.digest.subject", { title: lead.title, date: formatDate(locale, lead.deadline, { day: "numeric", month: "long" }) })
      : t("email.digest.subject_company", { name: cm!.name });
    const result = await sendEmail({
      userId: prof.id, to: company.contact_email || prof.email || "", template: "weekly_digest", subject,
      build: (links) => <DigestEmail locale={locale} matches={matches} moreCount={Math.max(0, live.length - 5)} closingSaved={closingSaved} companyMatch={cm} {...links} />,
    });
    if (result.status === "sent") stats.sent++;
    else if (result.status === "capped") stats.capped++;
    else stats.other++;
  }
  return stats;
}

/** Saved opportunity reminders at 7 and then 2 days from closing, once each. */
export async function sendDeadlineReminders() {
  const db = adminClient();
  const today = cairoToday();
  const { data: saved } = await db.from("saved_opportunities").select("*, opportunity:opportunities(*), company:companies(*)");
  let sent = 0;
  for (const row of (saved ?? []) as { company_id: string; opportunity_id: string; reminder_7_sent_at: string | null; reminder_2_sent_at: string | null; opportunity: Opportunity; company: Company }[]) {
    const o = row.opportunity;
    if (!o || o.status !== "published") continue;
    const days = daysBetween(today, o.deadline);
    const which = days <= 2 && days >= 0 && !row.reminder_2_sent_at ? "reminder_2_sent_at" : days <= 7 && days > 2 && !row.reminder_7_sent_at ? "reminder_7_sent_at" : null;
    if (!which) continue;
    await db.from("saved_opportunities").update({ [which]: new Date().toISOString() }).eq("company_id", row.company_id).eq("opportunity_id", row.opportunity_id);

    const { data: prof } = await db.from("profiles").select("*").eq("id", row.company.owner_id).single<Profile>();
    if (!prof) continue;
    const locale = prof.locale;
    const t = getT(locale);
    await db.from("notifications").insert({
      user_id: prof.id, kind: "deadline_reminder",
      title_ar: o.title_ar, body_ar: getT("ar")("notifications.deadline_body", { days }),
      title_en: o.title_en || o.title_ar, body_en: getT("en")("notifications.deadline_body", { days }),
      link: `/opportunities/${o.slug}`,
    });
    if (!prof.notify_deadline_reminders || !prof.email) continue;
    const item: DigestItem = { title: title(o, locale), type: t(`enums.opportunity_type.${o.type}`), reason: "", deadline: o.deadline, daysLeft: days, url: `${SITE_URL}/${locale}/opportunities/${o.slug}` };
    const r = await sendEmail({
      userId: prof.id, to: row.company.contact_email || prof.email, template: "deadline_reminder",
      subject: t("email.reminder.subject", { title: item.title, days }),
      build: (links) => <DeadlineReminderEmail locale={locale} item={item} {...links} />,
    });
    if (r.status === "sent") sent++;
  }
  return { sent };
}

/**
 * Weekly Tashbek, Sunday after the round: one email per person with intros still waiting for their
 * answer. Respects the intro email switch, unsubscribes and the weekly email cap.
 */
export async function sendIntroEmails(week: string) {
  const db = adminClient();
  const { data, error } = await db.rpc("worker_intro_digest", { p_week: week });
  if (error) throw new Error(`intro digest: ${error.message}`);
  const sectors = await getSectors();
  const stats = { sent: 0, capped: 0, other: 0 };
  type Row = { user_id: string; email: string; locale: Locale; intros: { other: Actor; reasons: IntroReason[] }[] };
  for (const row of (data ?? []) as Row[]) {
    const locale: Locale = row.locale === "en" ? "en" : "ar";
    const t = getT(locale);
    const tr = t as unknown as (key: string, values?: Record<string, string | number>) => string;
    const items = row.intros.slice(0, 3).map((i) => ({
      name: i.other?.name || t("social.member_name"),
      kind: t(`social.actor_kind.${(i.other?.kind ?? "member") as "company"}`),
      reasons: reasonLines(i.reasons, { t: tr, locale, sectorName: (slug) => sectorName(sectors, slug, locale) }, 3),
    }));
    if (!items.length) continue;
    const result = await sendEmail({
      userId: row.user_id, to: row.email, template: "weekly_intros",
      subject: t("email.intros.subject", { more: row.intros.length - 1, name: items[0].name }),
      build: (links) => <IntrosEmail locale={locale} items={items} {...links} />,
    });
    if (result.status === "sent") stats.sent++;
    else if (result.status === "capped") stats.capped++;
    else stats.other++;
  }
  return stats;
}
