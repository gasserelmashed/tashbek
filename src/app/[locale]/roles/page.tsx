import { FilterSheet } from "@/components/ui/filter-sheet";
import Link from "next/link";
import { getSectors } from "@/lib/data";
import { getOpenRoles } from "@/lib/talent-data";
import { getViewer } from "@/lib/auth/session";
import { serverClient } from "@/lib/supabase/server";
import { COMPENSATION_TYPES, TALENT_CATEGORIES, WORK_MODES, byFit, fitScore, type TalentProfile } from "@/lib/talent";
import { isOneOf } from "@/lib/taxonomy";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { RoleListItem, type T } from "@/components/talent/talent-ui";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("talent.board.title"), description: t("talent.board.description") };
}

/** The public board of roles that startups offer for a share instead of a salary. */
export default async function RolesPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const tt = t as unknown as T;
  const [sp, all, sectors, viewer] = await Promise.all([searchParams, getOpenRoles(), getSectors(), getViewer()]);
  let me: TalentProfile | null = null;
  if (viewer?.talent) {
    const { data } = await (await serverClient()).from("talent_profiles").select("*").eq("user_id", viewer.id).maybeSingle();
    me = (data as TalentProfile | null) ?? null;
  }
  const q = (one(sp.q) ?? "").trim().toLowerCase();
  const category = one(sp.category);
  const comp = one(sp.comp);
  const sector = one(sp.sector);
  const mode = one(sp.mode);
  const list = all.filter((r) =>
    (!q || `${r.title} ${r.description} ${r.skills.join(" ")} ${r.company?.name ?? ""}`.toLowerCase().includes(q)) &&
    (!isOneOf(TALENT_CATEGORIES, category) || r.category === category) &&
    (!isOneOf(COMPENSATION_TYPES, comp) || r.compensation_type === comp) &&
    (!sector || Boolean(r.company?.sectors.includes(sector))) &&
    (!isOneOf(WORK_MODES, mode) || r.work_mode === mode),
  );
  const fit = (r: (typeof list)[number]) => (me ? fitScore(me, { ...r, sectors: r.company?.sectors }) : 0);
  const sorted = me ? byFit(list, fit, (r) => r.created_at) : list;
  const filtered = Boolean(q || category || comp || sector || mode);
  return (
    <Container>
      <PageHeader
        title={t("talent.board.title")}
        description={t("talent.board.description")}
        actions={viewer?.company
          ? <Link href={`/${locale}/settings/company/roles/new`} className={buttonVariants({ size: "sm" })}>{t("talent.board.post_role")}</Link>
          : !viewer?.talent ? <Link href={viewer ? `/${locale}/talent/profile` : `/${locale}/signup?as=talent`} className={buttonVariants({ size: "sm" })}>{t("talent.board.join")}</Link> : null}
      />
      <Alert tone="info" className="mb-6">{t("talent.board.how")}</Alert>
      <FilterSheet label={t("common.filters")} active={filtered}>
        <form method="get" className="grid gap-3" aria-label={t("talent.board.filters")}>
        <div className="space-y-1 lg:col-span-2">
          <Label htmlFor="f-q">{t("talent.board.search")}</Label>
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
          {filtered ? <Link href={`/${locale}/roles`} className={buttonVariants({ variant: "ghost", size: "sm" })}>{t("common.clear")}</Link> : null}
        </div>
      </form>
      </FilterSheet>
      {sorted.length ? (
        <div className="space-y-4">
          {me ? <p className="text-sm text-muted">{t("talent.board.sorted_by_fit")}</p> : null}
          {sorted.map((r) => <RoleListItem key={r.id} locale={locale} t={tt} role={r} fit={me ? fit(r) : undefined} />)}
        </div>
      ) : (
        <EmptyState title={filtered ? t("talent.board.empty_filtered") : t("talent.board.empty")} body={t("talent.board.empty_body")} />
      )}
    </Container>
  );
}
