import Link from "next/link";
import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { Badge, Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { AdminNav } from "@/components/admin/admin-nav";

export default async function AdminOpportunitiesPage() {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const supabase = await serverClient();
  const [{ data }, { data: counts }] = await Promise.all([
    supabase.from("opportunities").select("id,title_ar,title_en,type,status,deadline,organizer_name,slug,review_requested_at,organization_id").order("created_at", { ascending: false }),
    supabase.from("matches").select("opportunity_id,passed_gate").eq("kind", "opportunity"),
  ]);
  const sent = new Map<string, number>();
  for (const m of counts ?? []) if (m.passed_gate) sent.set(m.opportunity_id, (sent.get(m.opportunity_id) ?? 0) + 1);
  const rows = [...(data ?? [])].sort((a, b) => Number(Boolean(b.status === "draft" && b.review_requested_at)) - Number(Boolean(a.status === "draft" && a.review_requested_at)));
  return (
    <Container>
      <PageHeader title={t("admin.nav_opportunities")} actions={<Link href={`/${locale}/admin/opportunities/new`} className={buttonVariants()}>{t("admin.new_opportunity")}</Link>} />
      <AdminNav locale={locale} current="opportunities" />
      {rows.length ? (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-bg text-muted"><tr>
              <th className="px-4 py-2 text-start">{t("admin.col_title")}</th><th className="px-4 text-start">{t("admin.col_type")}</th>
              <th className="px-4 text-start">{t("admin.col_deadline")}</th><th className="px-4 text-start">{t("admin.col_status")}</th>
              <th className="px-4 text-start">{t("admin.col_matches")}</th>
            </tr></thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="border-t border-line">
                  <td className="px-4 py-2"><Link className="font-semibold hover:underline" href={`/${locale}/admin/opportunities/${o.id}`}>{locale === "en" ? o.title_en || o.title_ar : o.title_ar}</Link><div className="text-xs text-muted">{o.organizer_name}{o.organization_id ? ` · ${t("admin.posted_by_accelerator")}` : ""}</div></td>
                  <td className="px-4">{t(`enums.opportunity_type.${o.type as "grant"}`)}</td>
                  <td className="px-4">{formatDate(locale, o.deadline)}</td>
                  <td className="px-4"><Badge tone={o.status === "published" ? "success" : o.status === "closed" ? "neutral" : "warning"}>{t(`enums.opportunity_status.${o.status as "draft"}`)}</Badge>{o.status === "draft" && o.review_requested_at ? <Badge tone="accent" className="ms-1">{t("admin.awaiting_review")}</Badge> : null}</td>
                  <td className="px-4">{sent.get(o.id) ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : <EmptyState title={t("admin.no_opportunities")} />}
    </Container>
  );
}
