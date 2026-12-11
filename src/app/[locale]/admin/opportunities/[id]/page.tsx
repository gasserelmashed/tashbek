import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getSectors } from "@/lib/data";
import { rerunMatching, setOpportunityStatus } from "@/lib/actions/operator";
import { countryOptions } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import type { Opportunity } from "@/lib/types";
import { Alert, Badge, Card, Container, PageHeader } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { AdminNav } from "@/components/admin/admin-nav";
import { OpportunityForm } from "@/components/admin/opportunity-form";

export default async function EditOpportunityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const { id } = await params;
  const saved = one((await searchParams).saved);
  const supabase = await serverClient();
  const [{ data }, sectors, { data: runs }, { data: orgs }] = await Promise.all([
    supabase.from("opportunities").select("*").eq("id", id).maybeSingle(),
    getSectors(),
    supabase.from("match_runs").select("*").eq("opportunity_id", id).order("started_at", { ascending: false }).limit(5),
    supabase.from("organizations").select("id,name").order("name"),
  ]);
  if (!data) notFound();
  const o = data as Opportunity;
  const initial: Record<string, unknown> = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === null ? (Array.isArray(v) ? [] : "") : v]));
  for (const k of ["eligible_sectors", "eligible_stages", "eligible_countries", "eligible_business_models", "required_languages"]) initial[k] = (o as Record<string, unknown>)[k] ?? [];
  initial.max_company_age_years = o.max_company_age_years === null ? "" : String(o.max_company_age_years);

  return (
    <Container className="max-w-4xl space-y-6">
      <PageHeader
        title={o.title_ar}
        description={<Badge tone={o.status === "published" ? "success" : o.status === "closed" ? "neutral" : "warning"}>{t(`enums.opportunity_status.${o.status}`)}</Badge>}
        actions={
          <>
            {o.status !== "draft" ? <Link href={`/${locale}/opportunities/${o.slug}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("admin.view_public")}</Link> : null}
            <Link href={`/${locale}/admin/matches?opportunity=${o.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("admin.inspect_matches")}</Link>
            {o.status === "published" ? (
              <>
                <form action={rerunMatching}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="locale" value={locale} /><Button type="submit" variant="secondary" size="sm">{t("admin.rerun")}</Button></form>
                <form action={setOpportunityStatus}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value="closed" /><input type="hidden" name="locale" value={locale} /><Button type="submit" variant="danger" size="sm">{t("admin.close")}</Button></form>
              </>
            ) : null}
          </>
        }
      />
      <AdminNav locale={locale} current="opportunities" />
      {o.status === "draft" && o.review_requested_at ? <Alert tone="info">{t("admin.review_requested_notice")}</Alert> : null}
      {saved === "published" ? <Alert tone="success">{t("admin.published_notice")}</Alert> : saved ? <Alert tone="success">{t("admin.saved_notice")}</Alert> : null}
      {runs?.length ? (
        <Card className="overflow-x-auto">
          <h2 className="mb-2 font-bold">{t("admin.runs_title")}</h2>
          <table className="w-full text-sm">
            <thead className="text-muted"><tr>
              <th className="text-start">{t("admin.col_trigger")}</th><th className="text-start">{t("admin.col_eligible")}</th><th className="text-start">{t("admin.col_sent_to_ai")}</th>
              <th className="text-start">{t("admin.col_cutoff")}</th><th className="text-start">{t("admin.col_passed")}</th><th className="text-start">{t("admin.col_status")}</th>
            </tr></thead>
            <tbody>{runs.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="py-1.5" dir="ltr">{r.trigger}</td><td>{r.eligible_count}</td><td>{r.sent_to_ai}</td><td>{r.cutoff_rule_score ?? "—"}</td><td>{r.passed_gate}</td>
                <td><Badge tone={r.status === "done" ? "success" : r.status === "failed" ? "danger" : "neutral"} title={r.error ?? undefined}>{r.status}</Badge></td>
              </tr>
            ))}</tbody>
          </table>
          {runs[0]?.error ? <p className="mt-2 text-sm text-danger" dir="ltr">{runs[0].error}</p> : null}
        </Card>
      ) : null}
      <OpportunityForm id={o.id} initial={initial} sectors={sectors} countries={countryOptions(locale)} status={o.status} organizations={orgs ?? []} />
    </Container>
  );
}
