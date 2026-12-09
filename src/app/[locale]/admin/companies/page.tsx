import Link from "next/link";
import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { countryName, formatDate } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import type { Company } from "@/lib/types";
import { Badge, Card, Container, PageHeader } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { AdminNav } from "@/components/admin/admin-nav";

export default async function AdminCompaniesPage() {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const supabase = await serverClient();
  const { data } = await supabase.from("companies").select("*").order("created_at", { ascending: false });
  const rows = (data ?? []) as Company[];
  return (
    <Container>
      <PageHeader title={t("admin.nav_companies")} description={t("admin.companies_count", { count: rows.length })}
        actions={<a href="/api/admin/companies.csv" className={buttonVariants({ variant: "secondary" })} download>{t("admin.export_csv")}</a>} />
      <AdminNav locale={locale} current="companies" />
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-bg text-muted"><tr>
            <th className="px-4 py-2 text-start">{t("admin.col_company")}</th><th className="px-4 text-start">{t("company.fields.country")}</th>
            <th className="px-4 text-start">{t("company.fields.stage")}</th><th className="px-4 text-start">{t("admin.col_completeness")}</th>
            <th className="px-4 text-start">{t("admin.col_flags")}</th><th className="px-4 text-start">{t("admin.col_date")}</th>
          </tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-t border-line">
                <td className="px-4 py-2">
                  {c.is_public ? <Link className="font-semibold hover:underline" href={`/${locale}/companies/${c.slug}`}>{c.company_name}</Link> : <span className="font-semibold">{c.company_name}</span>}
                  <div className="text-xs text-muted" dir="ltr">{c.contact_email}</div>
                </td>
                <td className="px-4">{countryName(locale, c.country)}</td>
                <td className="px-4">{t(`enums.stage.${c.stage}`)}</td>
                <td className="px-4"><Badge tone={c.completeness >= 70 ? "success" : c.completeness >= 60 ? "warning" : "danger"}>{c.completeness}%</Badge></td>
                <td className="px-4 text-xs">
                  {c.is_public ? t("admin.flag_public") : t("admin.flag_private")}
                  {c.consent_company_matches ? ` · ${t("admin.flag_company_matches")}` : ""}
                  {c.status !== "active" ? ` · ${c.status}` : ""}
                </td>
                <td className="px-4">{formatDate(locale, c.created_at, { dateStyle: "short" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Container>
  );
}
