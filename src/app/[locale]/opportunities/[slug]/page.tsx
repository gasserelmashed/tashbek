import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import ReactMarkdown from "react-markdown";
import { getOpportunity, getSectors, oppDescription, oppTitle, sectorName, todayCairo } from "@/lib/data";
import { getViewer } from "@/lib/auth/session";
import { needsCompanyForm } from "@/lib/auth/home";
import { myOpportunityMatches, mySavedIds } from "@/lib/viewer-matches";
import { serverClient } from "@/lib/supabase/server";
import { countryName, formatDate } from "@/lib/i18n";
import { failedChecks, softMismatches } from "@/lib/matching/filters";
import { pageI18n } from "@/lib/page";
import { Alert, Badge, Card, Container, Stars } from "@/components/ui/card";
import { ApplyButton, ApplyOnTashbek, SaveButton } from "@/components/opportunities/actions";
import { DeadlineText } from "@/components/opportunities/opportunity-card";
import { buttonVariants } from "@/components/ui/button";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await pageI18n();
  const o = await getOpportunity(decodeURIComponent((await params).slug));
  if (!o) return {};
  return { title: oppTitle(o, locale), description: `${o.organizer_name} · ${oppDescription(o, locale).slice(0, 150)}` };
}

export default async function OpportunityPage({ params }: Props) {
  const { locale, t } = await pageI18n();
  const slug = decodeURIComponent((await params).slug);
  const [o, sectors, today, viewer] = await Promise.all([getOpportunity(slug), getSectors(), todayCairo(), getViewer()]);
  if (!o) notFound();

  const company = viewer?.company ?? null;
  const match = company ? (await myOpportunityMatches(company.id, [o.id])).get(o.id) ?? null : null;
  const saved = company ? (await mySavedIds(company.id)).has(o.id) : false;
  const applyHere = o.accepts_applications && Boolean(company);
  let applied: { at: string; withdrawable: boolean } | null = null;
  if (applyHere) {
    const supabase = await serverClient();
    const { data } = await supabase.rpc("my_applications");
    const mine = ((data ?? []) as { opportunity_id: string; applied_at: string; withdrawable: boolean }[]).find((a) => a.opportunity_id === o.id);
    applied = mine ? { at: mine.applied_at, withdrawable: mine.withdrawable } : null;
  }
  if (match) {
    after(async () => {
      const supabase = await serverClient();
      await supabase.rpc("match_action", { p_match: match.id, p_action: "view" });
    });
  }
  const unmet = company && !match ? failedChecks(o, company, { today, skip: ["already_matched", "consent", "company_active", "deadline"] }) : [];
  // Sector / business-model labels never disqualify (the AI judges from the descriptions); say so.
  const labelGaps = company && !match && !unmet.length ? softMismatches(o, company) : [];
  const closed = o.status === "closed" || o.deadline < today;
  const reason = match ? (locale === "en" ? match.ai_reason_en : match.ai_reason_ar) : null;

  const any = t("opportunities.criteria_any");
  const list = (values: string[] | null, fmt: (v: string) => string) => (values && values.length ? values.map(fmt).join("، ") : any);
  const criteria: [string, string][] = [
    [t("opportunities.criteria_sectors"), list(o.eligible_sectors, (s) => sectorName(sectors, s, locale))],
    [t("opportunities.criteria_stages"), list(o.eligible_stages, (s) => t(`enums.stage.${s as "idea"}`))],
    [t("opportunities.criteria_countries"), list(o.eligible_countries, (c) => countryName(locale, c))],
    [t("opportunities.criteria_models"), list(o.eligible_business_models, (m) => t(`enums.business_model.${m as "b2b"}`))],
    [t("opportunities.criteria_age"), o.max_company_age_years !== null ? t("opportunities.max_years", { years: o.max_company_age_years }) : any],
    [t("opportunities.criteria_registration"), o.requires_legal_registration ? t("opportunities.registration_required") : t("opportunities.registration_not_required")],
    [t("opportunities.criteria_funding"), o.max_funding_raised ? t(`enums.funding_band.${o.max_funding_raised}`) : any],
    [t("opportunities.criteria_revenue"), o.max_revenue ? t(`enums.revenue_band.${o.max_revenue}`) : any],
    [t("opportunities.criteria_team"), o.min_team_size || o.max_team_size ? `${o.min_team_size ? t(`enums.team_size.${o.min_team_size}`) : "…"} – ${o.max_team_size ? t(`enums.team_size.${o.max_team_size}`) : "…"}` : any],
    [t("opportunities.criteria_languages"), list(o.required_languages, (l) => t(`enums.language.${l as "ar"}`))],
  ];

  return (
    <Container className="max-w-4xl space-y-6">
      <nav aria-label={t("common.breadcrumb")} className="hidden text-sm">
        <Link href={`/${locale}/opportunities`} className="text-primary hover:underline">{t("opportunities.title")}</Link>
      </nav>

      {closed ? <Alert tone="warning">{t("opportunities.closed_banner")}</Alert> : null}

      <header className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Badge tone="primary">{t(`enums.opportunity_type.${o.type}`)}</Badge>
          {o.cost_to_apply === "free" ? <Badge tone="success">{t("opportunities.free_to_apply")}</Badge> : <Badge tone="warning">{t("opportunities.paid_to_apply")}</Badge>}
        </div>
        <h1 className="text-2xl font-bold sm:text-2xl">{oppTitle(o, locale)}</h1>
        <p className="text-muted">
          {o.organizer_url ? <a href={o.organizer_url} target="_blank" rel="noopener noreferrer" className="underline">{o.organizer_name}</a> : o.organizer_name}
        </p>
        <p className="text-sm"><DeadlineText locale={locale} deadline={o.deadline} today={today} /></p>
      </header>

      {/* Personal fit, above the fold */}
      {company ? (
        match && reason ? (
          <Card className="border-primary/30 bg-primary-soft">
            <div className="flex flex-wrap items-center gap-2 font-semibold text-primary-strong">
              <Stars score={match.ai_score ?? 0} label={t("matches.score_label", { score: match.ai_score ?? 0 })} />
              {t("opportunities.why_you")}
            </div>
            <p className="mt-2">{reason}</p>
            {match.ai_concern ? <p className="mt-2 text-sm text-muted">{t("opportunities.check_this", { concern: match.ai_concern })}</p> : null}
          </Card>
        ) : unmet.length ? (
          <Card className="border-warning/30 bg-warning-soft">
            <p className="font-semibold">{t("opportunities.not_eligible_title")}</p>
            <ul className="mt-2 list-disc ps-5 text-sm">{unmet.map((c) => <li key={c}>{t(`checks.${c}`)}</li>)}</ul>
          </Card>
        ) : labelGaps.length ? (
          <Card>
            <p className="text-sm text-muted">
              {t("opportunities.label_mismatch", {
                targets: [
                  ...(labelGaps.includes("sector") ? (o.eligible_sectors ?? []).map((s) => sectorName(sectors, s, locale)) : []),
                  ...(labelGaps.includes("business_model") ? (o.eligible_business_models ?? []).map((m) => t(`enums.business_model.${m}`)) : []),
                ].join(locale === "ar" ? "، " : ", "),
              })}
            </p>
          </Card>
        ) : (
          <Card><p className="text-sm text-muted">{t("opportunities.eligible_no_match")}</p></Card>
        )
      ) : viewer ? (
        needsCompanyForm(viewer) ? (
          <Alert tone="info">
            {t("opportunities.finish_profile_for_fit")} <Link href={`/${locale}/onboarding`} className="font-semibold underline">{t("nav.finish_onboarding")}</Link>
          </Alert>
        ) : null
      ) : (
        <Alert tone="info">
          {t.rich("opportunities.sign_in_for_fit", { link: (c) => <Link className="font-semibold underline" href={`/${locale}/signup`}>{c}</Link> })}
        </Alert>
      )}

      {!closed ? (
        <div className="flex flex-wrap items-start gap-3">
          {applyHere ? (
            <>
              <ApplyOnTashbek opportunityId={o.id} organizer={o.organizer_name} applied={applied} />
              <ApplyButton url={o.application_url} opportunityId={o.id} matchId={match?.id} score={match?.ai_score} label={t("opportunities.program_page")} variant="secondary" />
            </>
          ) : (
            <ApplyButton url={o.application_url} opportunityId={o.id} matchId={match?.id} score={match?.ai_score} />
          )}
          {company ? <SaveButton opportunityId={o.id} matchId={match?.id} initiallySaved={saved} /> : null}
        </div>
      ) : null}
      <p className="text-xs text-muted">{o.accepts_applications ? (company ? t("opportunities.tashbek_apply_note") : t("opportunities.tashbek_apply_signin")) : t("opportunities.external_apply_note")}</p>

      <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
        <Card>
          <h2 className="mb-3 text-lg font-bold">{t("opportunities.about")}</h2>
          <div className="prose-opportunity" lang={locale === "en" && !o.description_en ? "ar" : locale} dir={locale === "en" && !o.description_en ? "rtl" : undefined}>
            <ReactMarkdown
              skipHtml
              components={{ a: ({ href: h, children }) => <a href={h} target="_blank" rel="noopener noreferrer nofollow">{children}</a> }}
            >
              {oppDescription(o, locale)}
            </ReactMarkdown>
          </div>
        </Card>
        <aside className="space-y-4">
          <Card className="space-y-2 text-sm">
            <h2 className="font-bold">{t("opportunities.key_facts")}</h2>
            <p><span className="text-muted">{t("opportunities.location")}: </span>{o.location_type === "online" ? t("enums.location_type.online") : `${t(`enums.location_type.${o.location_type}`)} · ${[o.location_city, countryName(locale, o.location_country)].filter(Boolean).join("، ")}`}</p>
            {o.starts_on ? <p><span className="text-muted">{t("opportunities.starts_on")}: </span>{formatDate(locale, o.starts_on)}</p> : null}
            <p><span className="text-muted">{t("opportunities.benefits")}: </span>{o.benefit_types.map((b) => t(`enums.benefit_type.${b}`)).join("، ")}</p>
            {o.benefit_amount_band ? <p><span className="text-muted">{t("opportunities.benefit_amount")}: </span>{t(`enums.benefit_band.${o.benefit_amount_band}`)}</p> : null}
            <p><span className="text-muted">{t("opportunities.equity")}: </span>{o.takes_equity ? t("opportunities.equity_yes", { pct: o.equity_percentage ?? "" }) : t("opportunities.equity_no")}</p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h2 className="font-bold">{t("opportunities.eligibility")}</h2>
            <dl className="space-y-1.5">
              {criteria.map(([k, v]) => (
                <div key={k}><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            {o.eligibility_notes ? <p className="border-t border-line pt-2">{o.eligibility_notes}</p> : null}
          </Card>
        </aside>
      </div>
      {!viewer ? (
        <div className="text-center"><Link href={`/${locale}/signup`} className={buttonVariants({ variant: "secondary" })}>{t("home.cta_register")}</Link></div>
      ) : null}
    </Container>
  );
}
