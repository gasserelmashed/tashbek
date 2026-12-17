import Link from "next/link";
import { getOpenOpportunities, getSectors, todayCairo } from "@/lib/data";
import { getViewer } from "@/lib/auth/session";
import { myOpportunityMatches } from "@/lib/viewer-matches";
import { countryName } from "@/lib/i18n";
import { daysBetween } from "@/lib/matching/filters";
import { COUNTRIES, OPPORTUNITY_TYPES, STAGES, isOneOf } from "@/lib/taxonomy";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { FilterSheet } from "@/components/ui/filter-sheet";
import { Container, EmptyState, PageHeader } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { OpportunityCard } from "@/components/opportunities/opportunity-card";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("opportunities.title"), description: t("opportunities.description") };
}

const WINDOWS = ["7", "30", "90"] as const;

export default async function OpportunitiesPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const sp = await searchParams;
  const [all, sectors, today, viewer] = await Promise.all([getOpenOpportunities(), getSectors(), todayCairo(), getViewer()]);

  const type = one(sp.type);
  const sector = one(sp.sector);
  const stage = one(sp.stage);
  const country = one(sp.country);
  const within = one(sp.within);

  const list = all.filter((o) =>
    (!isOneOf(OPPORTUNITY_TYPES, type) || o.type === type) &&
    (!sector || !o.eligible_sectors || o.eligible_sectors.includes(sector)) &&
    (!isOneOf(STAGES, stage) || !o.eligible_stages || o.eligible_stages.includes(stage)) &&
    (!country || !o.eligible_countries || o.eligible_countries.includes(country)) &&
    (!isOneOf(WINDOWS, within) || daysBetween(today, o.deadline) <= Number(within)),
  );

  const fits = viewer?.company ? await myOpportunityMatches(viewer.company.id, list.map((o) => o.id)) : null;
  const filtered = Boolean(type || sector || stage || country || within);

  return (
    <Container>
      <PageHeader title={t("opportunities.title")} description={t("opportunities.description")} />
      <FilterSheet label={t("common.filters")} active={filtered}>
        <form method="get" className="grid gap-3" aria-label={t("opportunities.filters")}>
        <div className="space-y-1">
          <Label htmlFor="f-type">{t("opportunities.filter_type")}</Label>
          <Select id="f-type" name="type" defaultValue={type ?? ""}>
            <option value="">{t("common.all")}</option>
            {OPPORTUNITY_TYPES.map((v) => <option key={v} value={v}>{t(`enums.opportunity_type.${v}`)}</option>)}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-sector">{t("opportunities.filter_sector")}</Label>
          <Select id="f-sector" name="sector" defaultValue={sector ?? ""}>
            <option value="">{t("common.all")}</option>
            {sectors.map((s) => <option key={s.slug} value={s.slug}>{locale === "ar" ? s.name_ar : s.name_en}</option>)}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-stage">{t("opportunities.filter_stage")}</Label>
          <Select id="f-stage" name="stage" defaultValue={stage ?? ""}>
            <option value="">{t("common.all")}</option>
            {STAGES.map((v) => <option key={v} value={v}>{t(`enums.stage.${v}`)}</option>)}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-country">{t("opportunities.filter_country")}</Label>
          <Select id="f-country" name="country" defaultValue={country ?? ""}>
            <option value="">{t("common.all")}</option>
            {COUNTRIES.map((c) => <option key={c} value={c}>{countryName(locale, c)}</option>)}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-within">{t("opportunities.filter_deadline")}</Label>
          <Select id="f-within" name="within" defaultValue={within ?? ""}>
            <option value="">{t("common.any_time")}</option>
            {WINDOWS.map((w) => <option key={w} value={w}>{t("opportunities.within_days", { days: Number(w) })}</option>)}
          </Select>
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit" className="flex-1">{t("opportunities.apply_filters")}</Button>
          {filtered ? <Link href={`/${locale}/opportunities`} className={buttonVariants({ variant: "ghost" })}>{t("common.clear")}</Link> : null}
        </div>
      </form>
      </FilterSheet>

      <p className="mb-4 text-sm text-muted" role="status">{t("opportunities.result_count", { count: list.length })}</p>
      {!viewer ? (
        <p className="mb-4 text-sm">
          {t.rich("opportunities.sign_in_for_fit", { link: (c) => <Link className="font-semibold text-primary underline" href={`/${locale}/signup`}>{c}</Link> })}
        </p>
      ) : null}

      {list.length ? (
        <div className="app-bleed grid gap-2">
          {list.map((o) => {
            const m = fits?.get(o.id);
            const reason = m ? (locale === "en" ? m.ai_reason_en : m.ai_reason_ar) : null;
            return <OpportunityCard key={o.id} o={o} locale={locale} today={today} fit={m?.ai_score && reason ? { score: m.ai_score, reason } : null} />;
          })}
        </div>
      ) : (
        <EmptyState title={filtered ? t("opportunities.no_results") : t("opportunities.none_open")} body={filtered ? t("opportunities.no_results_hint") : undefined} />
      )}
    </Container>
  );
}
