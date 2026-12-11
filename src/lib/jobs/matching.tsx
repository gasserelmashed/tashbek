import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient } from "../supabase/admin";
import type { Company, Match, Opportunity, Sector } from "../types";
import { cairoToday, daysBetween, isEligible } from "../matching/filters";
import { AI_CANDIDATES_PER_COMPANY, AI_CANDIDATES_PER_OPPORTUNITY, ruleScore, topByScore } from "../matching/score";
import {
  AI_CONCURRENCY, AI_MAX_CALLS_PER_RUN, AI_UNAVAILABLE, RATE_LIMITED, aiPreflight, assessCompanyFit, assessOpportunityFit, clampSentence, gate, mapLimit,
} from "../matching/ai";
import { COMPANY_MATCH_WINDOW_DAYS, PAIR_CANDIDATES_PER_COMPANY, pairFailedChecks, pairScore } from "../matching/pairs";
import { MATCHING_THRESHOLD } from "../completeness";
import { sendEmail } from "../email/send";
import { CompanyMatchEmail, UrgentEmail } from "../email/templates";
import { getT, type Locale } from "../i18n";
import { SITE_URL } from "../supabase/env";

type Db = SupabaseClient;

export class FatalRunError extends Error {}

async function sectorNames(db: Db) {
  const { data } = await db.from("sectors").select("slug,name_en,name_ar");
  return Object.fromEntries(((data ?? []) as Sector[]).map((s) => [s.slug, s.name_en]));
}

async function owner(db: Db, userId: string) {
  const { data } = await db.from("profiles").select("id,email,locale,notify_opportunity_matches,notify_company_matches,marketing_unsubscribed_at").eq("id", userId).single();
  return data as { id: string; email: string | null; locale: Locale; notify_opportunity_matches: boolean; notify_company_matches: boolean } | null;
}

function isDuplicate(error: { code?: string } | null) {
  return error?.code === "23505";
}

// ---------------------------------------------------------------------------
// Opportunity <-> company
// ---------------------------------------------------------------------------

type Candidate = { company: Company; opportunity: Opportunity; rule_score: number };

async function assessAndRecord(db: Db, runId: string, candidates: Candidate[], sectors: Record<string, string>) {
  const counts = { passed: 0, errors: 0 };
  let fatal: string | null = null;

  await mapLimit(candidates, AI_CONCURRENCY, async ({ company, opportunity, rule_score }) => {
    if (fatal) return;
    const result = await assessOpportunityFit(company, opportunity, sectors);
    if (!result.ok && result.fatal) {
      fatal = result.error;
      return;
    }
    const score = result.ok ? result.value.score : null;
    const g = gate(score);
    const row = {
      kind: "opportunity",
      company_id: company.id,
      opportunity_id: opportunity.id,
      run_id: runId,
      rule_score,
      ai_score: score,
      ai_reason_ar: result.ok ? result.value.reason_ar : null,
      ai_reason_en: result.ok ? result.value.reason_en : null,
      ai_concern: result.ok ? result.value.concern : null,
      ai_error: result.ok ? null : result.error,
      passed_gate: g.passed,
      state: g.state,
      model_version: result.model,
    };
    const { data: match, error } = await db.from("matches").insert(row).select("*").single();
    if (isDuplicate(error)) return;
    if (error) throw new Error(`insert match: ${error.message}`);
    if (!result.ok) counts.errors++;
    if (g.passed) {
      counts.passed++;
      await notifyOpportunityMatch(db, match as Match, company, opportunity);
    }
  });

  return { ...counts, fatal: fatal as string | null };
}

async function notifyOpportunityMatch(db: Db, match: Match, company: Company, opp: Opportunity) {
  await db.from("notifications").insert({
    user_id: company.owner_id,
    match_id: match.id,
    kind: "opportunity_match",
    title_ar: opp.title_ar,
    body_ar: match.ai_reason_ar ?? "",
    title_en: opp.title_en || opp.title_ar,
    body_en: match.ai_reason_en,
    link: `/opportunities/${opp.slug}`,
  });
  await db.from("matches").update({ state: "sent", sent_at: new Date().toISOString() }).eq("id", match.id);
  await maybeSendUrgent(db, match, company, opp);
}

/** Next Sunday 09:00 Cairo, as a date. */
function nextDigestDate(today: string) {
  const d = new Date(`${today}T00:00:00Z`);
  const add = (7 - d.getUTCDay()) % 7 || 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

/**
 * Urgent email: a score-5 match whose deadline is within 10 days, when the next digest would
 * arrive too late (fewer than 3 days before the deadline). At most 2 a month per founder.
 */
async function maybeSendUrgent(db: Db, match: Match, company: Company, opp: Opportunity) {
  if (match.ai_score !== 5) return;
  const today = cairoToday();
  const daysLeft = daysBetween(today, opp.deadline);
  if (daysLeft > 10 || daysBetween(nextDigestDate(today), opp.deadline) >= 3) return;
  const prof = await owner(db, company.owner_id);
  if (!prof?.email || !prof.notify_opportunity_matches) return;
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { count } = await db.from("email_log").select("id", { count: "exact", head: true })
    .eq("user_id", prof.id).eq("template", "urgent").in("status", ["sent", "reserved", "delivered", "opened"]).gte("sent_at", since);
  if ((count ?? 0) >= 2) return;

  const locale = prof.locale;
  const t = getT(locale);
  const title = locale === "en" ? opp.title_en || opp.title_ar : opp.title_ar;
  const item = {
    title, type: t(`enums.opportunity_type.${opp.type}`), reason: (locale === "en" ? match.ai_reason_en : match.ai_reason_ar) ?? "",
    deadline: opp.deadline, daysLeft, url: `${SITE_URL}/${locale}/opportunities/${opp.slug}`,
  };
  await sendEmail({
    userId: prof.id, to: company.contact_email || prof.email, template: "urgent",
    subject: t("email.urgent.subject", { title, days: daysLeft }),
    build: (links) => <UrgentEmail locale={locale} item={item} {...links} />,
  });
}

async function startRun(db: Db, fields: Record<string, unknown>) {
  const { data, error } = await db.from("match_runs").insert(fields).select("id").single();
  if (error) throw new Error(`start run: ${error.message}`);
  return data.id as string;
}

/** A run stopped by a rate limit or a missing key is put off, not failed. */
const runStatus = (fatal: string | null) =>
  !fatal ? "done" : fatal.startsWith(RATE_LIMITED) || fatal.startsWith(AI_UNAVAILABLE) ? "deferred" : "failed";

/** Throw before a run starts when no call could be made (no key, or today's free requests used). */
async function preflight(candidates: number) {
  if (!candidates) return;
  const reason = await aiPreflight();
  if (reason) throw new FatalRunError(reason);
}

async function finishRun(db: Db, id: string, fields: Record<string, unknown>) {
  await db.from("match_runs").update({ ...fields, finished_at: new Date().toISOString() }).eq("id", id);
}

/** Trigger: an opportunity is published (or re-run, or the nightly catch-up). Filter all active companies, AI pass on the top 40. */
export async function matchOpportunity(opportunityId: string, trigger: string) {
  const db = adminClient();
  const { data: opp } = await db.from("opportunities").select("*").eq("id", opportunityId).single();
  if (!opp || opp.status !== "published") return { skipped: "not published" };
  const today = cairoToday();

  const [{ data: companies }, { data: existing }] = await Promise.all([
    db.from("companies").select("*").eq("status", "active").gte("completeness", MATCHING_THRESHOLD).eq("consent_opportunity_emails", true),
    db.from("matches").select("company_id").eq("kind", "opportunity").eq("opportunity_id", opportunityId),
  ]);
  const matched = new Set((existing ?? []).map((m) => m.company_id));
  const eligible = ((companies ?? []) as Company[]).filter((c) => isEligible(opp, c, { today, alreadyMatched: matched.has(c.id) }));
  const scored = eligible.map((company) => ({ company, opportunity: opp as Opportunity, rule_score: ruleScore(opp, company, today) }));
  const { kept, cutoff } = topByScore(scored, Math.min(AI_CANDIDATES_PER_OPPORTUNITY, AI_MAX_CALLS_PER_RUN));
  await preflight(kept.length);

  const runId = await startRun(db, { trigger, opportunity_id: opportunityId, eligible_count: eligible.length, sent_to_ai: kept.length, cutoff_rule_score: cutoff });
  const result = await assessAndRecord(db, runId, kept, await sectorNames(db));
  await finishRun(db, runId, { status: runStatus(result.fatal), error: result.fatal, passed_gate: result.passed, errors: result.errors });
  if (result.fatal) throw new FatalRunError(result.fatal);
  return { eligible: eligible.length, assessed: kept.length, passed: result.passed };
}

/** Trigger: a company reaches 60% for the first time, or updates key fields. AI pass on the top 10 opportunities. */
export async function matchCompany(companyId: string, trigger: string) {
  const db = adminClient();
  const { data: company } = await db.from("companies").select("*").eq("id", companyId).single();
  if (!company || company.status !== "active" || company.completeness < MATCHING_THRESHOLD || !company.consent_opportunity_emails) {
    return { skipped: "company not matchable" };
  }
  const today = cairoToday();
  const minDeadline = new Date(Date.parse(`${today}T00:00:00Z`) + 3 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: opps }, { data: existing }] = await Promise.all([
    db.from("opportunities").select("*").eq("status", "published").gte("deadline", minDeadline),
    db.from("matches").select("opportunity_id").eq("kind", "opportunity").eq("company_id", companyId),
  ]);
  const matched = new Set((existing ?? []).map((m) => m.opportunity_id));
  const eligible = ((opps ?? []) as Opportunity[]).filter((o) => isEligible(o, company, { today, alreadyMatched: matched.has(o.id) }));
  const scored = eligible.map((opportunity) => ({ company: company as Company, opportunity, rule_score: ruleScore(opportunity, company, today) }));
  const { kept, cutoff } = topByScore(scored, AI_CANDIDATES_PER_COMPANY);
  await preflight(kept.length);

  const runId = await startRun(db, { trigger, company_id: companyId, eligible_count: eligible.length, sent_to_ai: kept.length, cutoff_rule_score: cutoff });
  const result = await assessAndRecord(db, runId, kept, await sectorNames(db));
  await finishRun(db, runId, { status: runStatus(result.fatal), error: result.fatal, passed_gate: result.passed, errors: result.errors });
  if (result.fatal) throw new FatalRunError(result.fatal);
  return { eligible: eligible.length, assessed: kept.length, passed: result.passed };
}

/** Operator preview: rules filter only, no AI, nothing sent. */
export function previewEligible(opp: Opportunity, companies: Company[]) {
  const today = cairoToday();
  return companies
    .filter((c) => isEligible(opp, c, { today, skip: ["already_matched"] }))
    .map((c) => ({ company: c, rule_score: ruleScore(opp, c, today) }))
    .sort((a, b) => b.rule_score - a.rule_score);
}

// ---------------------------------------------------------------------------
// Company <-> company
// ---------------------------------------------------------------------------

/** Founders whose company had a company match sent in the last 30 days. */
async function companiesAtCap(db: Db, ids: string[]) {
  if (!ids.length) return new Set<string>();
  const since = new Date(Date.now() - COMPANY_MATCH_WINDOW_DAYS * 86_400_000).toISOString();
  const list = ids.join(",");
  const { data } = await db.from("matches").select("company_id,other_company_id").eq("kind", "company")
    .not("sent_at", "is", null).gte("sent_at", since).or(`company_id.in.(${list}),other_company_id.in.(${list})`);
  const out = new Set<string>();
  for (const m of data ?? []) {
    if (m.company_id) out.add(m.company_id);
    if (m.other_company_id) out.add(m.other_company_id);
  }
  return out;
}

async function sendCompanyMatch(db: Db, match: Match, a: Company, b: Company) {
  await db.from("matches").update({ state: "sent", sent_at: new Date().toISOString() }).eq("id", match.id);
  for (const [me, other] of [[a, b], [b, a]] as const) {
    await db.from("notifications").insert({
      user_id: me.owner_id,
      match_id: match.id,
      kind: "company_match",
      title_ar: getT("ar")("notifications.company_match_title", { name: other.company_name }),
      body_ar: match.ai_suggestion_ar ?? "",
      title_en: getT("en")("notifications.company_match_title", { name: other.company_name }),
      body_en: match.ai_reason_en,
      link: `/matches?tab=companies`,
    });
    const prof = await owner(db, me.owner_id);
    if (prof?.email && prof.notify_company_matches) {
      const locale = prof.locale;
      const t = getT(locale);
      await sendEmail({
        userId: prof.id, to: me.contact_email || prof.email, template: "company_match",
        subject: t("email.company_match.subject", { name: other.company_name }),
        build: (links) => (
          <CompanyMatchEmail locale={locale} name={other.company_name} suggestion={(locale === "en" ? match.ai_reason_en : match.ai_suggestion_ar) ?? ""}
            firstStep={match.ai_first_step_ar ?? ""} url={`${SITE_URL}/${locale}/matches?tab=companies`} {...links} />
        ),
      });
    }
  }
}

/**
 * Release held company matches: at most one per founder per 30 days, and only if it cleared the gate.
 * When two clear in the same window, the higher-scoring one goes first and the other waits.
 */
export async function releaseCompanyMatches() {
  const db = adminClient();
  const { data: held } = await db.from("matches").select("*").eq("kind", "company").eq("passed_gate", true)
    .eq("state", "generated").is("sent_at", null).not("company_id", "is", null).not("other_company_id", "is", null)
    .order("ai_score", { ascending: false }).order("rule_score", { ascending: false });
  let released = 0;
  for (const m of (held ?? []) as Match[]) {
    const atCap = await companiesAtCap(db, [m.company_id!, m.other_company_id!]);
    if (atCap.size) continue;
    const { data: pair } = await db.from("companies").select("*").in("id", [m.company_id!, m.other_company_id!]);
    const a = pair?.find((c) => c.id === m.company_id) as Company | undefined;
    const b = pair?.find((c) => c.id === m.other_company_id) as Company | undefined;
    if (!a || !b || !a.consent_company_matches || !b.consent_company_matches) continue;
    await sendCompanyMatch(db, m, a, b);
    released++;
  }
  return { released };
}

export async function matchCompanyPairs(companyId: string) {
  const db = adminClient();
  const { data: a } = await db.from("companies").select("*").eq("id", companyId).single();
  if (!a) return { skipped: "missing" };
  const { data: others } = await db.from("companies").select("*").eq("status", "active").eq("consent_company_matches", true).neq("id", companyId);
  const { data: existing } = await db.from("matches").select("company_id,other_company_id").eq("kind", "company")
    .or(`company_id.eq.${companyId},other_company_id.eq.${companyId}`);
  const paired = new Set((existing ?? []).flatMap((m) => [m.company_id, m.other_company_id]));

  const now = new Date();
  const candidates = ((others ?? []) as Company[])
    .filter((b) => pairFailedChecks(a, b, paired.has(b.id)).length === 0)
    .map((b) => ({ b, rule_score: pairScore(a, b, now) }));
  const { kept, cutoff } = topByScore(candidates, PAIR_CANDIDATES_PER_COMPANY);
  await preflight(kept.length);
  const runId = await startRun(db, { trigger: "company_pairs", company_id: companyId, eligible_count: candidates.length, sent_to_ai: kept.length, cutoff_rule_score: cutoff });

  const sectors = await sectorNames(db);
  let passed = 0, suppressed = 0, errors = 0;
  let fatal: string | null = null;
  await mapLimit(kept, AI_CONCURRENCY, async ({ b, rule_score }) => {
    if (fatal) return;
    const r = await assessCompanyFit(a, b, sectors);
    if (!r.ok && r.fatal) {
      fatal = r.error;
      return;
    }
    const competitor = r.ok && r.value.is_competitor;
    const score = r.ok && !competitor ? r.value.score : null;
    const g = gate(score, competitor);
    const { error } = await db.from("matches").insert({
      kind: "company", company_id: a.id, other_company_id: b.id, run_id: runId, rule_score,
      ai_score: score, is_competitor: competitor,
      ai_suggestion_ar: r.ok && !competitor ? clampSentence(r.value.suggestion_ar, 400) : null,
      ai_first_step_ar: r.ok && !competitor ? clampSentence(r.value.first_step_ar) : null,
      ai_reason_en: r.ok && !competitor ? r.value.reason_en : null,
      ai_error: r.ok ? null : r.error, passed_gate: g.passed, state: g.state, model_version: r.model,
    });
    if (isDuplicate(error)) return;
    if (error) throw new Error(`insert company match: ${error.message}`);
    if (competitor) suppressed++;
    if (g.passed) passed++;
    if (!r.ok) errors++;
  });
  await finishRun(db, runId, { status: runStatus(fatal), error: fatal, passed_gate: passed, suppressed, errors });
  if (fatal) throw new FatalRunError(fatal);
  const released = await releaseCompanyMatches();
  return { candidates: candidates.length, assessed: kept.length, passed, suppressed, ...released };
}
