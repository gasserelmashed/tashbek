import Link from "next/link";
import { requireCompany } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { oppTitle, todayCairo } from "@/lib/data";
import { completeness, COMPANY_MATCHING_THRESHOLD, MATCHING_THRESHOLD } from "@/lib/completeness";
import { daysBetween } from "@/lib/matching/filters";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import type { Match, Opportunity } from "@/lib/types";
import { Alert, Card, Container, EmptyState, PageHeader, Stars } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { DeadlineText } from "@/components/opportunities/opportunity-card";
import { investorProgress } from "@/lib/investor";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("dashboard.title") };
}

export default async function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const viewer = await requireCompany(locale);
  const sp = await searchParams;
  const company = viewer.company;
  const supabase = await serverClient();
  const today = await todayCairo();

  const [{ data: matchRows }, { data: savedRows }, { data: companyMatches }, { data: investorRow }] = await Promise.all([
    supabase.from("matches").select("*, opportunity:opportunities(*)").eq("kind", "opportunity").eq("company_id", company.id)
      .eq("passed_gate", true).in("state", ["sent", "viewed", "saved"]).order("ai_score", { ascending: false }).order("created_at", { ascending: false }).limit(20),
    supabase.from("saved_opportunities").select("opportunity:opportunities(*)").eq("company_id", company.id),
    supabase.from("matches").select("id").eq("kind", "company").not("sent_at", "is", null).limit(1),
    supabase.from("company_investor_profiles").select("*").eq("company_id", company.id).maybeSingle(),
  ]);
  const investor = investorProgress(investorRow as Record<string, unknown> | null);
  const matches = ((matchRows ?? []) as (Match & { opportunity: Opportunity | null })[])
    .filter((m) => m.opportunity && m.opportunity.status === "published" && m.opportunity.deadline >= today).slice(0, 5);
  const closing = ((savedRows ?? []) as unknown as { opportunity: Opportunity | null }[])
    .map((r) => r.opportunity).filter((o): o is Opportunity => Boolean(o && o.status === "published" && daysBetween(today, o.deadline) >= 0 && daysBetween(today, o.deadline) <= 14))
    .sort((a, b) => a.deadline.localeCompare(b.deadline));

  const { percent, missing } = completeness(company);
  const stored = company.completeness;

  return (
    <Container className="space-y-6">
      <PageHeader title={t("dashboard.greeting", { name: company.company_name })} description={t("dashboard.description")} />
      {one(sp.welcome) ? <Alert tone="success" title={t("dashboard.welcome_title")}>{t("dashboard.welcome_body")}</Alert> : null}
      {one(sp.notice) === "password_updated" ? <Alert tone="success">{t("auth.notices.password_updated")}</Alert> : null}
      {stored < MATCHING_THRESHOLD ? (
        <Alert tone="warning" title={t("dashboard.below_threshold_title")}>{t("dashboard.below_threshold_body", { percent: stored, threshold: MATCHING_THRESHOLD })}</Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <section aria-labelledby="zone-matches" className="space-y-3 lg:col-span-2">
          <div className="flex items-end justify-between gap-2">
            <h2 id="zone-matches" className="text-lg font-bold">{t("dashboard.zone_matches")}</h2>
            <Link href={`/${locale}/matches`} className="text-sm font-semibold text-primary hover:underline">{t("dashboard.all_matches")}</Link>
          </div>
          {matches.length ? (
            <ul className="space-y-3">
              {matches.map((m) => (
                <li key={m.id}>
                  <Card className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/${locale}/opportunities/${m.opportunity!.slug}`} className="font-bold hover:text-primary hover:underline">{oppTitle(m.opportunity!, locale)}</Link>
                      <Stars score={m.ai_score ?? 0} label={t("matches.score_label", { score: m.ai_score ?? 0 })} />
                    </div>
                    <p className="text-sm">{locale === "en" ? m.ai_reason_en : m.ai_reason_ar}</p>
                    <p className="text-sm"><DeadlineText locale={locale} deadline={m.opportunity!.deadline} today={today} /></p>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={t("dashboard.no_matches_title")} body={stored >= MATCHING_THRESHOLD ? t("dashboard.no_matches_body") : t("dashboard.no_matches_incomplete")}
              action={<Link href={`/${locale}/opportunities`} className={buttonVariants({ variant: "secondary" })}>{t("home.cta_browse")}</Link>} />
          )}
        </section>

        <div className="space-y-6">
          <section aria-labelledby="zone-closing" className="space-y-3">
            <h2 id="zone-closing" className="text-lg font-bold">{t("dashboard.zone_closing")}</h2>
            {closing.length ? (
              <Card>
                <ul className="divide-y divide-line">
                  {closing.map((o) => (
                    <li key={o.id} className="py-2 first:pt-0 last:pb-0">
                      <Link href={`/${locale}/opportunities/${o.slug}`} className="font-semibold hover:underline">{oppTitle(o, locale)}</Link>
                      <p className="text-sm"><DeadlineText locale={locale} deadline={o.deadline} today={today} /></p>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : (
              <p className="text-sm text-muted">{t("dashboard.no_closing")}</p>
            )}
          </section>

          <section aria-labelledby="zone-profile" className="space-y-3">
            <h2 id="zone-profile" className="text-lg font-bold">{t("dashboard.zone_profile")}</h2>
            <Card className="space-y-3">
              <div>
                <div className="flex items-center justify-between text-sm"><span>{t("dashboard.completeness")}</span><span className="font-bold">{percent}%</span></div>
                <div className="mt-1 h-2 rounded-full bg-bg" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={t("dashboard.completeness")}>
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${percent}%` }} />
                </div>
              </div>
              {percent < COMPANY_MATCHING_THRESHOLD ? <p className="text-sm text-muted">{t("dashboard.company_matching_needs", { threshold: COMPANY_MATCHING_THRESHOLD })}</p> : null}
              {missing.length ? (
                <div>
                  <p className="text-sm font-semibold">{t("dashboard.missing_fields")}</p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {missing.slice(0, 5).map((f) => (
                      <li key={f}><Link className="text-primary underline" href={`/${locale}/settings/company#field-${f}`}>{t(`company.fields.${f}`)}</Link></li>
                    ))}
                  </ul>
                </div>
              ) : <p className="text-sm text-success">{t("dashboard.profile_complete")}</p>}
              {companyMatches?.length ? <Link href={`/${locale}/matches?tab=companies`} className="block text-sm font-semibold text-primary hover:underline">{t("dashboard.company_match_ready")}</Link> : null}
            </Card>
            <Card className="space-y-2">
              <div className="flex items-center justify-between text-sm"><span>{t("investor.dashboard.title")}</span><span className="font-bold">{investor.percent}%</span></div>
              <p className="text-sm text-muted">{investor.filled ? t("investor.dashboard.body_started", { filled: investor.filled, total: investor.total }) : t("investor.dashboard.body_empty")}</p>
              <Link href={`/${locale}/settings/company/investors`} className="block text-sm font-semibold text-primary hover:underline">{investor.filled ? t("investor.dashboard.continue") : t("investor.dashboard.start")}</Link>
            </Card>
          </section>
        </div>
      </div>
    </Container>
  );
}
