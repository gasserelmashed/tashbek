import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrgMember } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getSectors, oppTitle } from "@/lib/data";
import { deleteOrgDraft, requestReview, setOrgOpportunityStatus } from "@/lib/actions/org";
import { countryOptions } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import type { Opportunity } from "@/lib/types";
import { Alert, Container, PageHeader } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { OpportunityForm } from "@/components/admin/opportunity-form";
import { ProgramStatus } from "@/components/org/org-ui";

export default async function OrgProgramPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const { id } = await params;
  const saved = one((await searchParams).saved);
  const supabase = await serverClient();
  const { data } = await supabase.from("opportunities").select("*").eq("id", id).maybeSingle();
  const o = data as Opportunity | null;
  if (!o?.organization_id) notFound();
  const { viewer, org } = await requireOrgMember(locale, o.organization_id);
  if (org.id !== o.organization_id || !viewer.organizations.some((x) => x.id === o.organization_id)) notFound();
  const [sectors, { count }] = await Promise.all([
    getSectors(),
    supabase.from("applications").select("id", { count: "exact", head: true }).eq("opportunity_id", o.id),
  ]);

  const initial: Record<string, unknown> = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === null ? "" : v]));
  for (const k of ["eligible_sectors", "eligible_stages", "eligible_countries", "eligible_business_models", "required_languages"]) initial[k] = (o as Record<string, unknown>)[k] ?? [];
  initial.max_company_age_years = o.max_company_age_years === null ? "" : String(o.max_company_age_years);
  const hidden = (status?: string) => (
    <>
      <input type="hidden" name="id" value={o.id} />
      <input type="hidden" name="locale" value={locale} />
      {status ? <input type="hidden" name="status" value={status} /> : null}
    </>
  );

  return (
    <Container className="max-w-4xl space-y-6">
      <nav aria-label={t("common.breadcrumb")} className="hidden text-sm">
        <Link href={`/${locale}/org`} className="text-primary hover:underline">{org.name}</Link>
      </nav>
      <PageHeader
        title={oppTitle(o, locale)}
        description={<ProgramStatus locale={locale} o={o} />}
        actions={
          <>
            {o.accepts_applications ? (
              <Link href={`/${locale}/org/opportunities/${o.id}/applicants`} className={buttonVariants({ size: "sm" })}>{t("org.applicants_count", { count: count ?? 0 })}</Link>
            ) : null}
            {o.status !== "draft" ? <Link href={`/${locale}/opportunities/${o.slug}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("admin.view_public")}</Link> : null}
            {o.status === "draft" && !o.review_requested_at && !org.can_publish ? (
              <form action={requestReview}>{hidden()}<Button type="submit" variant="secondary" size="sm">{t("org.submit_for_review")}</Button></form>
            ) : null}
            {o.status === "published" ? (
              <form action={setOrgOpportunityStatus}>{hidden("closed")}<Button type="submit" variant="danger" size="sm">{t("org.close_program")}</Button></form>
            ) : null}
            {o.status === "draft" ? (
              <form action={deleteOrgDraft}>{hidden()}<Button type="submit" variant="ghost" size="sm">{t("org.delete_draft")}</Button></form>
            ) : null}
          </>
        }
      />
      {saved === "published" ? <Alert tone="success">{t("admin.published_notice")}</Alert>
        : saved === "review" ? <Alert tone="success">{t("org.review_notice")}</Alert>
        : saved === "review_failed" ? <Alert tone="danger">{t("org.errors.review_failed")}</Alert>
        : saved ? <Alert tone="success">{t("admin.saved_notice")}</Alert> : null}
      {o.status === "draft" && o.review_requested_at ? <Alert tone="info">{t("org.in_review_banner")}</Alert> : null}
      <OpportunityForm mode="org" org={org} id={o.id} initial={initial} sectors={sectors} countries={countryOptions(locale)} status={o.status} />
    </Container>
  );
}
