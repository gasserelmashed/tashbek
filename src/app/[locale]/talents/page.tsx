import { FilterSheet } from "@/components/ui/filter-sheet";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getSectors } from "@/lib/data";
import { ROLE_COLUMNS } from "@/lib/talent-data";
import { COMPENSATION_TYPES, TALENT_CATEGORIES, WORK_MODES, byFit, fitScore, type CompanyConnection, type EquityRole, type TalentCard } from "@/lib/talent";
import { isOneOf } from "@/lib/taxonomy";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { ConnectionBadge, TalentFacts, fitBadge, type T } from "@/components/talent/talent-ui";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("talent.directory.title") };
}

/** People who want to work for a share. Only startup owners and the platform team can browse them. */
export default async function TalentDirectoryPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const tt = t as unknown as T;
  const viewer = await requireUser(locale, `/${locale}/talents`);
  const canBrowse = Boolean(viewer.company) || viewer.role === "operator";
  if (!canBrowse) {
    return (
      <Container className="max-w-2xl space-y-6">
        <PageHeader title={t("talent.directory.title")} description={t("talent.directory.description")} />
        <Alert tone="info" title={t("talent.directory.only_companies_title")}>{t("talent.directory.only_companies_body")}</Alert>
        <div className="flex flex-wrap gap-3">
          {viewer.talent ? null : <Link href={`/${locale}/onboarding`} className={buttonVariants()}>{t("talent.directory.register_company")}</Link>}
          <Link href={`/${locale}/roles`} className={buttonVariants({ variant: "secondary" })}>{t("talent.directory.see_roles")}</Link>
        </div>
      </Container>
    );
  }
  const supabase = await serverClient();
  const [{ data: rows }, { data: roleRows }, { data: conRows }, sectors, sp] = await Promise.all([
    supabase.rpc("talent_directory"),
    viewer.company ? supabase.from("equity_roles").select(ROLE_COLUMNS).eq("company_id", viewer.company.id).eq("status", "open") : Promise.resolve({ data: [] }),
    viewer.company ? supabase.rpc("my_company_talent_connections") : Promise.resolve({ data: [] }),
    getSectors(),
    searchParams,
  ]);
  const people = (rows ?? []) as TalentCard[];
  const roles = (roleRows ?? []) as EquityRole[];
  const connections = (conRows ?? []) as CompanyConnection[];
  const statusOf = new Map(connections.filter((c) => c.status !== "withdrawn").map((c) => [c.talent_id, c.status]));
  const companySectors = viewer.company?.sectors ?? [];
  const best = (p: TalentCard) => roles.length ? Math.max(...roles.map((r) => fitScore(p, { ...r, sectors: companySectors }))) : 0;

  const q = (one(sp.q) ?? "").trim().toLowerCase();
  const category = one(sp.category);
  const comp = one(sp.comp);
  const sector = one(sp.sector);
  const mode = one(sp.mode);
  const list = people.filter((p) =>
    (!q || `${p.display_name} ${p.headline ?? ""} ${p.skills.join(" ")} ${p.bio ?? ""}`.toLowerCase().includes(q)) &&
    (!isOneOf(TALENT_CATEGORIES, category) || p.primary_role === category) &&
    (!isOneOf(COMPENSATION_TYPES, comp) || p.compensation_types.includes(comp)) &&
    (!sector || p.sectors.includes(sector)) &&
    (!isOneOf(WORK_MODES, mode) || p.work_modes.includes(mode)),
  );
  const sorted = roles.length ? byFit(list, best, (p) => p.created_at) : list;
  const filtered = Boolean(q || category || comp || sector || mode);
  return (
    <Container>
      <PageHeader
        title={t("talent.directory.title")}
        description={t("talent.directory.description")}
        actions={viewer.company ? <Link href={`/${locale}/settings/company/roles`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("talent.directory.my_roles")}</Link> : null}
      />
      {viewer.company && !roles.length ? (
        <Alert tone="info" className="mb-6">
          {t("talent.directory.no_roles")}{" "}
          <Link href={`/${locale}/settings/company/roles/new`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("talent.directory.add_role")}</Link>
        </Alert>
      ) : null}
      <FilterSheet label={t("common.filters")} active={filtered}>
        <form method="get" className="grid gap-3" aria-label={t("talent.board.filters")}>
        <div className="space-y-1 lg:col-span-2">
          <Label htmlFor="f-q">{t("talent.directory.search")}</Label>
          <Input id="f-q" name="q" type="search" defaultValue={one(sp.q) ?? ""} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-category">{t("talent.board.filter_category")}</Label>
          <Select id="f-category" name="category" defaultValue={category ?? ""}>
            <option value="">{t("common.all")}</option>
            {TALENT_CATEGORIES.map((c) => <option key={c} value={c}>{t(`talent.categories.${c}`)}</option>)}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-comp">{t("talent.board.filter_comp")}</Label>
          <Select id="f-comp" name="comp" defaultValue={comp ?? ""}>
            <option value="">{t("common.all")}</option>
            {COMPENSATION_TYPES.map((c) => <option key={c} value={c}>{t(`talent.compensation.${c}`)}</option>)}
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
          <Label htmlFor="f-mode">{t("talent.board.filter_mode")}</Label>
          <Select id="f-mode" name="mode" defaultValue={mode ?? ""}>
            <option value="">{t("common.all")}</option>
            {WORK_MODES.map((m) => <option key={m} value={m}>{t(`talent.work_modes.${m}`)}</option>)}
          </Select>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-6">
          <Button type="submit" size="sm">{t("opportunities.apply_filters")}</Button>
          {filtered ? <Link href={`/${locale}/talents`} className={buttonVariants({ variant: "ghost", size: "sm" })}>{t("common.clear")}</Link> : null}
        </div>
      </form>
      </FilterSheet>
      <p className="mb-4 text-sm text-muted" role="status">{t("talent.directory.count", { count: sorted.length })}</p>
      {sorted.length ? (
        <div className="app-bleed grid gap-2">
          {sorted.map((p) => {
            const status = statusOf.get(p.user_id);
            return (
              <Card key={p.user_id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-lg font-bold">
                    <Link href={`/${locale}/talents/${p.user_id}`} className="hover:text-primary hover:underline">{p.display_name}</Link>
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {roles.length ? fitBadge(tt, best(p)) : null}
                    {status ? <ConnectionBadge t={tt} status={status} /> : null}
                  </div>
                </div>
                <TalentFacts locale={locale} t={tt} person={p} sectors={sectors} />
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState title={filtered ? t("talent.directory.empty_filtered") : t("talent.directory.empty")} body={t("talent.directory.empty_body")} />
      )}
    </Container>
  );
}
