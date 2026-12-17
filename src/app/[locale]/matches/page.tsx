import Link from "next/link";
import { requireCompany } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getSectors, oppTitle, sectorName, todayCairo } from "@/lib/data";
import { countryName } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import type { Match, Opportunity } from "@/lib/types";
import { Badge, Card, Container, EmptyState, PageHeader, Stars } from "@/components/ui/card";
import { DeadlineText } from "@/components/opportunities/opportunity-card";
import { MatchActions } from "@/components/matches/match-actions";
import { CompanyLogo } from "@/components/companies/company-card";
import { ApplyButton } from "@/components/opportunities/actions";
import { cn } from "@/lib/cn";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("matches.title") };
}

type CompanyMatchRow = {
  match_id: string; ai_score: number | null; suggestion_ar: string | null; first_step_ar: string | null; reason_en: string | null;
  state: string; feedback: string | null; sent_at: string; other_name: string; other_slug: string; other_logo: string | null;
  other_one_liner: string; other_country: string; other_stage: "idea"; other_sectors: string[]; other_is_public: boolean;
  other_founder: string; other_email: string | null;
};

export default async function MatchesPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const viewer = await requireCompany(locale);
  const tab = one((await searchParams).tab) === "companies" ? "companies" : "opportunities";
  const supabase = await serverClient();
  const today = await todayCairo();
  const sectors = await getSectors();

  const tabs = [
    { id: "opportunities", label: t("matches.tab_opportunities") },
    { id: "companies", label: t("matches.tab_companies") },
  ];

  let body: React.ReactNode;
  if (tab === "opportunities") {
    const { data } = await supabase.from("matches").select("*, opportunity:opportunities(*)").eq("kind", "opportunity")
      .eq("company_id", viewer.company.id).eq("passed_gate", true).neq("state", "dismissed").order("ai_score", { ascending: false }).order("created_at", { ascending: false });
    const rows = ((data ?? []) as (Match & { opportunity: Opportunity | null })[]).filter((m) => m.opportunity);
    const open = rows.filter((m) => m.opportunity!.deadline >= today && m.opportunity!.status === "published");
    body = open.length ? (
      <ul className="app-bleed space-y-2">
        {open.map((m) => {
          const o = m.opportunity!;
          return (
            <li key={m.id}>
              <Card className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <Badge tone="primary">{t(`enums.opportunity_type.${o.type}`)}</Badge>
                    <h2 className="text-lg font-bold"><Link href={`/${locale}/opportunities/${o.slug}`} className="hover:text-primary hover:underline">{oppTitle(o, locale)}</Link></h2>
                    <p className="text-sm text-muted">{o.organizer_name}</p>
                  </div>
                  <Stars score={m.ai_score ?? 0} label={t("matches.score_label", { score: m.ai_score ?? 0 })} />
                </div>
                <p>{locale === "en" ? m.ai_reason_en : m.ai_reason_ar}</p>
                <p className="text-sm"><DeadlineText locale={locale} deadline={o.deadline} today={today} /></p>
                <div className="flex flex-wrap gap-2">
                  <ApplyButton url={o.application_url} opportunityId={o.id} matchId={m.id} score={m.ai_score} className="min-h-10 px-4 text-sm" />
                </div>
                <MatchActions matchId={m.id} kind="opportunity" state={m.state} feedback={m.feedback} score={m.ai_score} />
              </Card>
            </li>
          );
        })}
      </ul>
    ) : (
      <EmptyState title={t("matches.empty_title")} body={t("matches.empty_body")} />
    );
  } else {
    const { data } = await supabase.rpc("my_company_matches");
    const rows = ((data ?? []) as CompanyMatchRow[]).filter((r) => r.state !== "dismissed");
    body = rows.length ? (
      <ul className="app-bleed space-y-2">
        {rows.map((r) => (
          <li key={r.match_id}>
            <Card className="space-y-3">
              <div className="flex items-center gap-3">
                <CompanyLogo name={r.other_name} url={r.other_logo} />
                <div>
                  <h2 className="text-lg font-bold">
                    {r.other_is_public ? <Link href={`/${locale}/companies/${r.other_slug}`} className="hover:text-primary hover:underline">{r.other_name}</Link> : r.other_name}
                  </h2>
                  <p className="text-sm text-muted">{countryName(locale, r.other_country)} · {t(`enums.stage.${r.other_stage}`)} · {r.other_sectors.map((s) => sectorName(sectors, s, locale)).join("، ")}</p>
                </div>
              </div>
              <p className="text-sm text-muted">{r.other_one_liner}</p>
              <div className="rounded-lg bg-primary-soft p-3">
                <p className="font-semibold text-primary-strong">{t("matches.why_talk")}</p>
                <p>{locale === "en" ? r.reason_en ?? r.suggestion_ar : r.suggestion_ar}</p>
                {r.first_step_ar ? <p className="mt-2 text-sm">{t("matches.first_step", { step: r.first_step_ar })}</p> : null}
              </div>
              <p className="text-sm">
                {r.other_email ? <>{t("matches.contact_person", { name: r.other_founder })} <a className="font-semibold text-primary underline" dir="ltr" href={`mailto:${r.other_email}`}>{r.other_email}</a></> : t("matches.no_contact")}
              </p>
              <MatchActions matchId={r.match_id} kind="company" state={r.state} feedback={r.feedback} score={r.ai_score} />
            </Card>
          </li>
        ))}
      </ul>
    ) : (
      <EmptyState title={t("matches.empty_companies_title")} body={viewer.company.consent_company_matches ? t("matches.empty_companies_body") : t("matches.companies_disabled")} />
    );
  }

  return (
    <Container className="max-w-4xl">
      <PageHeader title={t("matches.title")} description={t("matches.description")} />
      <nav aria-label={t("matches.tabs_label")} className="mb-6 flex gap-1 border-b border-line">
        {tabs.map((x) => (
          <Link key={x.id} href={`/${locale}/matches${x.id === "companies" ? "?tab=companies" : ""}`} aria-current={tab === x.id ? "page" : undefined}
            className={cn("-mb-px min-h-11 border-b-2 px-4 py-2 text-sm font-semibold", tab === x.id ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink")}>
            {x.label}
          </Link>
        ))}
      </nav>
      {body}
    </Container>
  );
}
