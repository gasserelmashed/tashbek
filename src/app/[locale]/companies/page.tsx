import Link from "next/link";
import { getPublicCompanies, getSectors } from "@/lib/data";
import { countryName } from "@/lib/i18n";
import { STAGES, isOneOf } from "@/lib/taxonomy";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { FilterSheet } from "@/components/ui/filter-sheet";
import { Container, EmptyState, PageHeader } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { CompanyCard } from "@/components/companies/company-card";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("companies.title"), description: t("companies.description") };
}

export default async function CompaniesPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const sp = await searchParams;
  const [all, sectors] = await Promise.all([getPublicCompanies(), getSectors()]);
  const q = (one(sp.q) ?? "").trim().toLowerCase();
  const sector = one(sp.sector);
  const stage = one(sp.stage);
  const country = one(sp.country);
  const countries = [...new Set(all.map((c) => c.country))].sort();
  const list = all.filter((c) =>
    (!q || `${c.company_name} ${c.one_liner}`.toLowerCase().includes(q)) &&
    (!sector || c.sectors.includes(sector)) &&
    (!isOneOf(STAGES, stage) || c.stage === stage) &&
    (!country || c.country === country),
  );
  const filtered = Boolean(q || sector || stage || country);
  return (
    <Container>
      <PageHeader title={t("companies.title")} description={t("companies.description")} />
      <FilterSheet label={t("common.filters")} active={filtered}>
        <form method="get" className="grid gap-3" aria-label={t("companies.filters")}>
        <div className="space-y-1">
          <Label htmlFor="f-q">{t("companies.search")}</Label>
          <Input id="f-q" name="q" type="search" defaultValue={one(sp.q) ?? ""} />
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
            {countries.map((c) => <option key={c} value={c}>{countryName(locale, c)}</option>)}
          </Select>
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit" className="flex-1">{t("opportunities.apply_filters")}</Button>
          {filtered ? <Link href={`/${locale}/companies`} className={buttonVariants({ variant: "ghost" })}>{t("common.clear")}</Link> : null}
        </div>
      </form>
      </FilterSheet>
      <p className="mb-4 text-sm text-muted" role="status">{t("companies.result_count", { count: list.length })}</p>
      {list.length ? (
        <div className="app-bleed grid gap-2">
          {list.map((c) => <CompanyCard key={c.id} c={c} locale={locale} sectors={sectors} />)}
        </div>
      ) : (
        <EmptyState title={t("companies.no_results")} />
      )}
    </Container>
  );
}
