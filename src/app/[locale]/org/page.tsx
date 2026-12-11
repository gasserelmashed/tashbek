import Link from "next/link";
import { requireOrgMember } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { oppTitle, todayCairo } from "@/lib/data";
import { formatDate } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import type { ApplicationStatus, Opportunity } from "@/lib/types";
import { Alert, Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { OrgSwitcher, ProgramStatus } from "@/components/org/org-ui";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("org.title") };
}

type Row = Pick<Opportunity, "id" | "slug" | "title_ar" | "title_en" | "type" | "status" | "deadline" | "review_requested_at" | "accepts_applications">;

export default async function OrgHomePage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const sp = await searchParams;
  const { viewer, org } = await requireOrgMember(locale, one(sp.org));
  const supabase = await serverClient();
  const today = await todayCairo();

  const { data } = await supabase.from("opportunities")
    .select("id,slug,title_ar,title_en,type,status,deadline,review_requested_at,accepts_applications")
    .eq("organization_id", org.id).order("created_at", { ascending: false });
  const programs = (data ?? []) as Row[];
  const { data: apps } = programs.length
    ? await supabase.from("applications").select("opportunity_id,status").in("opportunity_id", programs.map((p) => p.id))
    : { data: [] };
  const counts = new Map<string, { total: number; fresh: number }>();
  for (const a of (apps ?? []) as { opportunity_id: string; status: ApplicationStatus }[]) {
    const c = counts.get(a.opportunity_id) ?? { total: 0, fresh: 0 };
    c.total += 1;
    if (a.status === "new") c.fresh += 1;
    counts.set(a.opportunity_id, c);
  }
  const live = programs.filter((p) => p.status === "published" && p.deadline >= today).length;
  const totalApps = apps?.length ?? 0;
  const fresh = [...counts.values()].reduce((n, c) => n + c.fresh, 0);
  const newHref = `/${locale}/org/opportunities/new${viewer.organizations.length > 1 ? `?org=${org.id}` : ""}`;

  return (
    <Container className="space-y-6">
      <OrgSwitcher locale={locale} orgs={viewer.organizations} current={org.id} />
      <PageHeader title={org.name} description={t("org.description")}
        actions={<>
          <Link href={`/${locale}/org/team?org=${org.id}`} className={buttonVariants({ variant: "secondary" })}>{t("team.title")}</Link>
          <Link href={newHref} className={buttonVariants()}>{t("org.new_program")}</Link>
        </>} />
      {one(sp.joined) ? <Alert tone="success" title={t("org.joined_title", { org: org.name })}>{t("org.joined_body")}</Alert> : null}
      {one(sp.deleted) ? <Alert tone="success">{t("org.deleted_notice")}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        {([[t("org.stat_live"), live], [t("org.stat_applicants"), totalApps], [t("org.stat_new"), fresh]] as const).map(([label, value]) => (
          <Card key={label} className="p-4"><p className="text-xs text-muted">{label}</p><p className="text-2xl font-bold">{value}</p></Card>
        ))}
      </div>

      {!org.can_publish ? <Alert tone="info">{t("org.review_explainer")}</Alert> : null}

      {programs.length ? (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-bg text-muted"><tr>
              <th className="px-4 py-2 text-start">{t("org.col_program")}</th>
              <th className="px-4 text-start">{t("admin.col_deadline")}</th>
              <th className="px-4 text-start">{t("admin.col_status")}</th>
              <th className="px-4 text-start">{t("org.col_applicants")}</th>
              <th className="px-4"><span className="sr-only">{t("org.col_actions")}</span></th>
            </tr></thead>
            <tbody>
              {programs.map((p) => {
                const c = counts.get(p.id);
                return (
                  <tr key={p.id} className="border-t border-line">
                    <td className="px-4 py-3">
                      <Link className="font-semibold hover:underline" href={`/${locale}/org/opportunities/${p.id}`}>{oppTitle(p, locale)}</Link>
                      <div className="text-xs text-muted">{t(`enums.opportunity_type.${p.type}`)}</div>
                    </td>
                    <td className="px-4">{formatDate(locale, p.deadline)}</td>
                    <td className="px-4"><ProgramStatus locale={locale} o={p} /></td>
                    <td className="px-4">
                      {p.accepts_applications ? (
                        <span>{c?.total ?? 0}{c?.fresh ? <span className="ms-1 text-xs font-semibold text-accent">{t("org.new_count", { count: c.fresh })}</span> : null}</span>
                      ) : <span className="text-xs text-muted">{t("org.external_only")}</span>}
                    </td>
                    <td className="px-4 text-end">
                      {p.accepts_applications ? (
                        <Link className={buttonVariants({ variant: "secondary", size: "sm" })} href={`/${locale}/org/opportunities/${p.id}/applicants`}>{t("org.view_applicants")}</Link>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : (
        <EmptyState title={t("org.empty_title")} body={t("org.empty_body")} action={<Link href={newHref} className={buttonVariants()}>{t("org.new_program")}</Link>} />
      )}
    </Container>
  );
}
