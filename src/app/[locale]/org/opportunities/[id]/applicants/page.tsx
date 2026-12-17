import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, Phone, Globe } from "lucide-react";
import { requireOrgMember } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getSectors, oppTitle, sectorName } from "@/lib/data";
import { reviewApplication } from "@/lib/actions/org";
import { countryName, formatDate } from "@/lib/i18n";
import { STAGES } from "@/lib/taxonomy";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { APPLICATION_STATUSES, type Applicant, type Opportunity } from "@/lib/types";
import { Badge, Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { ApplicationBadge } from "@/components/org/org-ui";

export default async function ApplicantsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await serverClient();
  const { data } = await supabase.from("opportunities").select("id,slug,title_ar,title_en,organization_id,deadline,status").eq("id", id).maybeSingle();
  const o = data as Pick<Opportunity, "id" | "slug" | "title_ar" | "title_en" | "organization_id" | "deadline" | "status"> | null;
  if (!o?.organization_id) notFound();
  const { org } = await requireOrgMember(locale, o.organization_id);
  if (org.id !== o.organization_id) notFound();

  const [{ data: rows }, sectors] = await Promise.all([supabase.rpc("org_applicants", { p_opportunity: o.id }), getSectors()]);
  const all = (rows ?? []) as Applicant[];

  // Filters (GET form, so a filtered view can be bookmarked or shared inside the team).
  const f = { status: one(sp.status) ?? "", stage: one(sp.stage) ?? "", sector: one(sp.sector) ?? "", country: one(sp.country) ?? "", raising: one(sp.raising) ?? "", q: (one(sp.q) ?? "").trim() };
  const q = f.q.toLowerCase();
  const shown = all.filter((a) =>
    (!f.status || a.status === f.status) && (!f.stage || a.stage === f.stage) && (!f.sector || a.sectors.includes(f.sector))
    && (!f.country || a.country === f.country) && (!f.raising || a.currently_raising)
    && (!q || [a.company_name, a.one_liner, a.founder_name, a.note ?? ""].some((s) => s.toLowerCase().includes(q))));
  const countries = [...new Set(all.map((a) => a.country))].sort();
  const usedSectors = [...new Set(all.flatMap((a) => a.sectors))];
  const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, all.filter((a) => a.status === s).length]));
  const base = `/${locale}/org/opportunities/${o.id}/applicants`;
  const csvRows = [
    ["company", "status", "stage", "country", "sectors", "founder", "email", "phone", "website", "applied_at", "note"],
    ...shown.map((a) => [a.company_name, a.status, a.stage, a.country, a.sectors.join(" "), a.founder_name, a.contact_email, a.phone ?? "", a.website ?? "", a.applied_at.slice(0, 10), a.note ?? ""]),
  ];
  const csv = `data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + csvRows.map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\n"))}`;

  return (
    <Container className="space-y-6">
      <nav aria-label={t("common.breadcrumb")} className="hidden flex flex-wrap gap-2 text-sm">
        <Link href={`/${locale}/org`} className="text-primary hover:underline">{org.name}</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/${locale}/org/opportunities/${o.id}`} className="text-primary hover:underline">{oppTitle(o, locale)}</Link>
      </nav>
      <PageHeader title={t("org.applicants_title")} description={t("org.applicants_description", { total: all.length })}
        actions={shown.length ? <a href={csv} download={`applicants-${o.slug}.csv`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("org.download_csv")}</a> : null} />

      <nav aria-label={t("org.filter_status")} className="flex flex-wrap gap-1 border-b border-line">
        {[["", t("common.all"), all.length] as const, ...APPLICATION_STATUSES.map((s) => [s, t(`enums.application_status.${s}`), byStatus[s]] as const)].map(([s, label, n]) => (
          <Link key={s || "all"} href={`${base}${s ? `?status=${s}` : ""}`} aria-current={f.status === s ? "page" : undefined}
            className={`-mb-px min-h-11 border-b-2 px-4 py-2 text-sm font-semibold ${f.status === s ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink"}`}>
            {label} <span className="text-xs">({n})</span>
          </Link>
        ))}
      </nav>

      <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {f.status ? <input type="hidden" name="status" value={f.status} /> : null}
        <label className="lg:col-span-2"><span className="sr-only">{t("org.filter_search")}</span>
          <Input name="q" defaultValue={f.q} placeholder={t("org.filter_search")} /></label>
        <label><span className="sr-only">{t("org.filter_stage")}</span>
          <Select name="stage" defaultValue={f.stage}><option value="">{t("org.filter_stage")}</option>{STAGES.map((s) => <option key={s} value={s}>{t(`enums.stage.${s}`)}</option>)}</Select></label>
        <label><span className="sr-only">{t("org.filter_sector")}</span>
          <Select name="sector" defaultValue={f.sector}><option value="">{t("org.filter_sector")}</option>{usedSectors.map((s) => <option key={s} value={s}>{sectorName(sectors, s, locale)}</option>)}</Select></label>
        <label><span className="sr-only">{t("org.filter_country")}</span>
          <Select name="country" defaultValue={f.country}><option value="">{t("org.filter_country")}</option>{countries.map((c) => <option key={c} value={c}>{countryName(locale, c)}</option>)}</Select></label>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="raising" value="1" defaultChecked={Boolean(f.raising)} className="size-5" />{t("org.filter_raising")}</label>
          <Button type="submit" size="sm">{t("org.filter_apply")}</Button>
        </div>
      </form>

      {shown.length ? (
        <ul className="app-bleed space-y-2">
          {shown.map((a) => (
            <li key={a.application_id}>
              <Card className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {a.logo_url ? <img src={a.logo_url} alt="" className="size-12 rounded-lg border border-line object-cover" /> : <div className="grid size-12 place-items-center rounded-lg bg-primary-soft font-bold text-primary" aria-hidden="true">{a.company_name.slice(0, 1)}</div>}
                    <div>
                      <h2 className="text-lg font-bold">{a.is_public ? <Link className="hover:underline" href={`/${locale}/companies/${a.slug}`}>{a.company_name}</Link> : a.company_name}</h2>
                      <p className="text-sm">{a.one_liner}</p>
                    </div>
                  </div>
                  <div className="text-end text-xs text-muted">
                    <ApplicationBadge locale={locale} status={a.status} />
                    <p className="mt-1">{t("org.applied_on", { date: formatDate(locale, a.applied_at) })}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="primary">{t(`enums.stage.${a.stage}`)}</Badge>
                  <Badge>{[a.city, countryName(locale, a.country)].filter(Boolean).join("، ")}</Badge>
                  {a.sectors.map((s) => <Badge key={s}>{sectorName(sectors, s, locale)}</Badge>)}
                  {a.currently_raising ? <Badge tone="accent">{t("org.raising")}</Badge> : null}
                </div>
                <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                  <div><dt className="text-muted">{t("company.fields.team_size")}</dt><dd>{t(`enums.team_size.${a.team_size}`)}</dd></div>
                  <div><dt className="text-muted">{t("company.fields.revenue_status")}</dt><dd>{t(`enums.revenue_band.${a.revenue_status}`)}</dd></div>
                  <div><dt className="text-muted">{t("company.fields.funding_raised")}</dt><dd>{t(`enums.funding_band.${a.funding_raised}`)}</dd></div>
                  <div><dt className="text-muted">{t("company.fields.legal_status")}</dt><dd>{t(`enums.legal_status.${a.legal_status}`)}</dd></div>
                  <div><dt className="text-muted">{t("company.fields.founded_year")}</dt><dd>{a.founded_year ?? "—"}</dd></div>
                  <div><dt className="text-muted">{t("company.fields.needs")}</dt><dd>{a.needs.map((n) => t(`enums.need.${n}`)).join("، ")}</dd></div>
                </dl>
                <p className="text-sm"><span className="text-muted">{t("company.fields.customer_description")}: </span>{a.customer_description}</p>
                {a.note ? <blockquote className="rounded-lg bg-bg p-3 text-sm"><span className="font-semibold">{t("org.applicant_note")}: </span>{a.note}</blockquote> : null}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                  <span className="font-semibold">{a.founder_name} <span className="font-normal text-muted">· {a.founder_role}</span></span>
                  <a className="inline-flex items-center gap-1 text-primary hover:underline" href={`mailto:${a.contact_email}`} dir="ltr"><Mail className="size-4" aria-hidden="true" />{a.contact_email}</a>
                  {a.phone ? <a className="inline-flex items-center gap-1 text-primary hover:underline" href={`tel:${a.phone}`} dir="ltr"><Phone className="size-4" aria-hidden="true" />{a.phone}</a> : null}
                  {a.website ? <a className="inline-flex items-center gap-1 text-primary hover:underline" href={a.website} target="_blank" rel="noopener noreferrer nofollow" dir="ltr"><Globe className="size-4" aria-hidden="true" />{a.website.replace(/^https?:\/\//, "")}</a> : null}
                </div>
                <form action={reviewApplication} className="grid gap-2 border-t border-line pt-3 sm:grid-cols-[12rem_1fr_auto] sm:items-start">
                  <input type="hidden" name="application_id" value={a.application_id} />
                  <input type="hidden" name="opportunity_id" value={o.id} />
                  <input type="hidden" name="locale" value={locale} />
                  <label><span className="sr-only">{t("org.review_status")}</span>
                    <Select name="status" defaultValue={a.status}>{APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{t(`enums.application_status.${s}`)}</option>)}</Select></label>
                  <label><span className="sr-only">{t("org.review_note_label")}</span>
                    <Textarea name="review_note" rows={1} maxLength={2000} defaultValue={a.review_note ?? ""} placeholder={t("org.review_note_label")} /></label>
                  <Button type="submit" variant="secondary">{t("org.review_save")}</Button>
                </form>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={all.length ? t("org.no_filtered") : t("org.no_applicants_title")} body={all.length ? undefined : t("org.no_applicants_body")} />
      )}
    </Container>
  );
}
