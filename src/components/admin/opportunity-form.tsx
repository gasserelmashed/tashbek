"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useLang } from "@/lib/use-lang";
import {
  BENEFIT_BANDS, BENEFIT_TYPES, BUSINESS_MODELS, COUNTRIES, FUNDING_BANDS, LANGUAGES, LOCATION_TYPES, OPPORTUNITY_TYPES,
  REVENUE_BANDS, STAGES, TEAM_SIZES,
} from "@/lib/taxonomy";
import { opportunitySchema } from "@/lib/validation/opportunity";
import { flattenErrors, type FieldErrors } from "@/lib/validation/company";
import { previewOpportunity, saveOpportunity, type Preview } from "@/lib/actions/operator";
import { saveOrgOpportunity } from "@/lib/actions/org";
import type { Sector } from "@/lib/types";
import type { CountryOption } from "@/lib/i18n";
import { Button } from "../ui/button";
import { Checkbox, ChoiceGroup, Field, Input, Select, Textarea } from "../ui/form";
import { Alert, Card } from "../ui/card";

type Values = Record<string, unknown>;

const DEFAULTS: Values = {
  title_ar: "", title_en: "", type: "", organizer_name: "", organizer_url: "", description_ar: "", description_en: "",
  application_url: "", deadline: "", starts_on: "", location_type: "online", location_country: "", location_city: "",
  cost_to_apply: "free", benefit_types: [], benefit_amount_band: "", takes_equity: false, equity_percentage: "",
  eligible_sectors: [], eligible_stages: [], eligible_countries: [], eligible_business_models: [], max_company_age_years: "",
  requires_legal_registration: false, max_funding_raised: "", max_revenue: "", min_team_size: "", max_team_size: "",
  required_languages: [], eligibility_notes: "", accepts_applications: false, organization_id: "",
};

type Intent = "draft" | "publish" | "review";

export function OpportunityForm({ id, initial, sectors, countries, status, mode = "admin", organizations, org }: {
  id?: string; initial?: Values; sectors: Sector[]; status?: string;
  /** Built on the server (countryOptions) so names match between server render and hydration. */
  countries: CountryOption[];
  /** "org": an accelerator editing its own program (no matching preview, organizer is the accelerator). */
  mode?: "admin" | "org";
  /** Admin only: accelerators an opportunity can belong to. */
  organizations?: { id: string; name: string }[];
  /** Org mode: the accelerator. */
  org?: { id: string; name: string; can_publish: boolean };
}) {
  const isOrg = mode === "org";
  const t = useTranslations();
  const locale = useLang();
  const router = useRouter();
  const [values, setValues] = useState<Values>({ ...DEFAULTS, ...(isOrg && org ? { organizer_name: org.name } : {}), ...(initial ?? {}) });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, start] = useTransition();

  const set = (name: string) => (v: unknown) => { setValues((x) => ({ ...x, [name]: v })); setPreview(null); };
  const str = (n: string) => (values[n] == null ? "" : String(values[n]));
  const arr = (n: string) => (Array.isArray(values[n]) ? (values[n] as string[]) : []);
  const err = (n: string) => (errors[n] ? t(errors[n] as never) : null);
  const optional = t("common.optional");

  function check() {
    const r = opportunitySchema.safeParse(values);
    const errs = r.success ? {} : flattenErrors(r.error);
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) requestAnimationFrame(() => (document.getElementById(first) ?? document.querySelector<HTMLElement>(`#field-${first} input`))?.focus());
    return !first;
  }

  const runPreview = () => {
    if (!check()) return;
    start(async () => {
      const r = await previewOpportunity({ id, values });
      if ("errors" in r) setErrors(r.errors);
      else setPreview(r);
    });
  };

  const save = (intent: Intent) => {
    if (!check()) return;
    start(async () => {
      const r = isOrg && org
        ? await saveOrgOpportunity({ id, locale, orgId: org.id, values, intent })
        : await saveOpportunity({ id, locale, values, publish: intent === "publish" });
      if (r?.errors) setErrors(r.errors);
      else if (r?.message) setMessage(r.message);
      else if (r?.id) {
        setMessage(null);
        const saved = intent === "publish" ? "published" : intent === "review" ? "review" : "draft";
        router.push(`/${locale}/${isOrg ? "org" : "admin"}/opportunities/${r.id}?saved=${saved}`);
        router.refresh();
      }
    });
  };

  const enumSelect = (name: string, list: readonly string[], ns: string, required = false) => (
    <Field id={name} label={t(`admin.fields.${name}` as never)} error={err(name)} required={required} optionalLabel={optional}>
      {(a) => (
        <Select {...a} value={str(name)} onChange={(e) => set(name)(e.target.value)}>
          <option value="">{required ? t("common.choose") : t("admin.no_limit")}</option>
          {list.map((v) => <option key={v} value={v}>{t(`enums.${ns}.${v}` as never)}</option>)}
        </Select>
      )}
    </Field>
  );

  return (
    <form noValidate onSubmit={(e) => e.preventDefault()} className="space-y-6">
      {Object.values(errors).some(Boolean) ? (
        <Alert tone="danger" title={t("company.error_summary", { count: Object.values(errors).filter(Boolean).length })}>
          <ul className="list-disc ps-5">{Object.entries(errors).filter(([, v]) => v).map(([k, v]) => <li key={k}><a className="underline" href={`#field-${k}`}>{t(`admin.fields.${k}` as never)}</a>: {t(v as never)}</li>)}</ul>
        </Alert>
      ) : null}
      {message ? <Alert tone="danger">{t(message as never)}</Alert> : null}

      <Card className="space-y-5">
        <h2 className="text-lg font-bold">{t("admin.section_basics")}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="title_ar" label={t("admin.fields.title_ar")} error={err("title_ar")} required>
            {(a) => <Input {...a} dir="rtl" lang="ar" value={str("title_ar")} onChange={(e) => set("title_ar")(e.target.value)} />}
          </Field>
          <Field id="title_en" label={t("admin.fields.title_en")} error={err("title_en")} optionalLabel={optional}>
            {(a) => <Input {...a} dir="ltr" lang="en" value={str("title_en")} onChange={(e) => set("title_en")(e.target.value)} />}
          </Field>
          {enumSelect("type", OPPORTUNITY_TYPES, "opportunity_type", true)}
          <Field id="deadline" label={t("admin.fields.deadline")} error={err("deadline")} required>
            {(a) => <Input {...a} type="date" value={str("deadline")} onChange={(e) => set("deadline")(e.target.value)} />}
          </Field>
          <Field id="organizer_name" label={t("admin.fields.organizer_name")} hint={isOrg ? t("org.organizer_locked") : undefined} error={err("organizer_name")} required>
            {(a) => <Input {...a} value={str("organizer_name")} readOnly={isOrg} onChange={(e) => set("organizer_name")(e.target.value)} />}
          </Field>
          <Field id="organizer_url" label={t("admin.fields.organizer_url")} error={err("organizer_url")} optionalLabel={optional}>
            {(a) => <Input {...a} dir="ltr" type="url" value={str("organizer_url")} onChange={(e) => set("organizer_url")(e.target.value)} />}
          </Field>
          <Field id="application_url" label={t("admin.fields.application_url")} hint={t("admin.hints.application_url")} error={err("application_url")} required>
            {(a) => <Input {...a} dir="ltr" type="url" value={str("application_url")} onChange={(e) => set("application_url")(e.target.value)} />}
          </Field>
          <Field id="starts_on" label={t("admin.fields.starts_on")} error={err("starts_on")} optionalLabel={optional}>
            {(a) => <Input {...a} type="date" value={str("starts_on")} onChange={(e) => set("starts_on")(e.target.value)} />}
          </Field>
        </div>
        <Checkbox id="accepts_applications" label={t("admin.fields.accepts_applications")} hint={t("admin.hints.accepts_applications")}
          checked={values.accepts_applications === true} onChange={set("accepts_applications")} />
        {!isOrg && organizations?.length ? (
          <Field id="organization_id" label={t("admin.fields.organization_id")} hint={t("admin.hints.organization_id")} error={err("organization_id")} optionalLabel={optional}>
            {(a) => (
              <Select {...a} value={str("organization_id")} onChange={(e) => set("organization_id")(e.target.value)}>
                <option value="">{t("admin.no_organization")}</option>
                {organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </Select>
            )}
          </Field>
        ) : null}
        <Field id="description_ar" label={t("admin.fields.description_ar")} hint={t("admin.hints.markdown")} error={err("description_ar")} required>
          {(a) => <Textarea {...a} dir="rtl" lang="ar" rows={8} value={str("description_ar")} onChange={(e) => set("description_ar")(e.target.value)} />}
        </Field>
        <Field id="description_en" label={t("admin.fields.description_en")} hint={t("admin.hints.markdown")} error={err("description_en")} optionalLabel={optional}>
          {(a) => <Textarea {...a} dir="ltr" lang="en" rows={6} value={str("description_en")} onChange={(e) => set("description_en")(e.target.value)} />}
        </Field>
      </Card>

      <Card className="space-y-5">
        <h2 className="text-lg font-bold">{t("admin.section_logistics")}</h2>
        <ChoiceGroup name="location_type" type="radio" legend={t("admin.fields.location_type")} error={err("location_type")} required
          options={LOCATION_TYPES.map((v) => ({ value: v, label: t(`enums.location_type.${v}`) }))} value={[str("location_type")]} onChange={(v) => set("location_type")(v[0])} />
        {values.location_type !== "online" ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="location_country" label={t("admin.fields.location_country")} error={err("location_country")} required>
              {(a) => (
                <Select {...a} value={str("location_country")} onChange={(e) => set("location_country")(e.target.value)}>
                  <option value="">{t("common.choose")}</option>
                  {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </Select>
              )}
            </Field>
            <Field id="location_city" label={t("admin.fields.location_city")} error={err("location_city")} optionalLabel={optional}>
              {(a) => <Input {...a} value={str("location_city")} onChange={(e) => set("location_city")(e.target.value)} />}
            </Field>
          </div>
        ) : null}
        <ChoiceGroup name="cost_to_apply" type="radio" legend={t("admin.fields.cost_to_apply")} required
          options={[{ value: "free", label: t("opportunities.free_to_apply") }, { value: "paid", label: t("opportunities.paid_to_apply") }]}
          value={[str("cost_to_apply")]} onChange={(v) => set("cost_to_apply")(v[0])} />
        <ChoiceGroup name="benefit_types" legend={t("admin.fields.benefit_types")} error={err("benefit_types")} required
          options={BENEFIT_TYPES.map((v) => ({ value: v, label: t(`enums.benefit_type.${v}`) }))} value={arr("benefit_types")} onChange={set("benefit_types")} />
        {enumSelect("benefit_amount_band", BENEFIT_BANDS, "benefit_band")}
        <Checkbox id="takes_equity" label={t("admin.fields.takes_equity")} checked={values.takes_equity === true} onChange={set("takes_equity")} />
        {values.takes_equity ? (
          <Field id="equity_percentage" label={t("admin.fields.equity_percentage")} error={err("equity_percentage")} required>
            {(a) => <Input {...a} value={str("equity_percentage")} onChange={(e) => set("equity_percentage")(e.target.value)} placeholder="5%" />}
          </Field>
        ) : null}
      </Card>

      <Card className="space-y-5">
        <div>
          <h2 className="text-lg font-bold">{t("admin.section_eligibility")}</h2>
          <p className="text-sm text-muted">{t("admin.eligibility_hint")}</p>
        </div>
        <ChoiceGroup name="eligible_sectors" legend={t("admin.fields.eligible_sectors")} optionalLabel={optional}
          options={sectors.map((s) => ({ value: s.slug, label: locale === "ar" ? s.name_ar : s.name_en }))} value={arr("eligible_sectors")} onChange={set("eligible_sectors")} />
        <ChoiceGroup name="eligible_stages" legend={t("admin.fields.eligible_stages")} optionalLabel={optional}
          options={STAGES.map((v) => ({ value: v, label: t(`enums.stage.${v}`) }))} value={arr("eligible_stages")} onChange={set("eligible_stages")} />
        <ChoiceGroup name="eligible_countries" legend={t("admin.fields.eligible_countries")} optionalLabel={optional}
          options={countries.slice(0).sort((a, b) => COUNTRIES.indexOf(a.value as never) - COUNTRIES.indexOf(b.value as never))} value={arr("eligible_countries")} onChange={set("eligible_countries")} />
        <ChoiceGroup name="eligible_business_models" legend={t("admin.fields.eligible_business_models")} optionalLabel={optional}
          options={BUSINESS_MODELS.map((v) => ({ value: v, label: t(`enums.business_model.${v}`) }))} value={arr("eligible_business_models")} onChange={set("eligible_business_models")} />
        <ChoiceGroup name="required_languages" legend={t("admin.fields.required_languages")} optionalLabel={optional}
          options={LANGUAGES.map((v) => ({ value: v, label: t(`enums.language.${v}`) }))} value={arr("required_languages")} onChange={set("required_languages")} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="max_company_age_years" label={t("admin.fields.max_company_age_years")} error={err("max_company_age_years")} optionalLabel={optional}>
            {(a) => <Input {...a} inputMode="numeric" value={str("max_company_age_years")} onChange={(e) => set("max_company_age_years")(e.target.value)} />}
          </Field>
          {enumSelect("max_funding_raised", FUNDING_BANDS, "funding_band")}
          {enumSelect("max_revenue", REVENUE_BANDS, "revenue_band")}
          {enumSelect("min_team_size", TEAM_SIZES, "team_size")}
          {enumSelect("max_team_size", TEAM_SIZES, "team_size")}
        </div>
        <Checkbox id="requires_legal_registration" label={t("admin.fields.requires_legal_registration")} checked={values.requires_legal_registration === true} onChange={set("requires_legal_registration")} />
        <Field id="eligibility_notes" label={t("admin.fields.eligibility_notes")} error={err("eligibility_notes")} optionalLabel={optional}>
          {(a) => <Textarea {...a} rows={3} value={str("eligibility_notes")} onChange={(e) => set("eligibility_notes")(e.target.value)} />}
        </Field>
      </Card>

      {!isOrg ? <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{t("admin.preview_title")}</h2>
          <Button variant="secondary" onClick={runPreview} disabled={pending}>{t("admin.preview_button")}</Button>
        </div>
        <p className="text-sm text-muted">{t("admin.preview_hint")}</p>
        {preview ? (
          <div className="space-y-3" role="status">
            <p className="font-semibold">{t("admin.preview_count", { count: preview.count, total: preview.total })}</p>
            {preview.count === 0 ? <Alert tone="warning">{t("admin.preview_none")}</Alert> : null}
            {preview.top.length ? (
              <ol className="grid gap-1 text-sm sm:grid-cols-2">
                {preview.top.map((c) => <li key={c.slug}>{c.name} <span className="text-muted">({c.score})</span></li>)}
              </ol>
            ) : null}
            {preview.duplicates.length ? (
              <Alert tone="warning" title={t("admin.duplicate_warning")}>
                <ul className="list-disc ps-5">{preview.duplicates.map((d) => <li key={d.id}><a className="underline" href={`/${locale}/admin/opportunities/${d.id}`}>{d.title}</a> ({t(`enums.opportunity_status.${d.status as "draft"}`)})</li>)}</ul>
              </Alert>
            ) : null}
          </div>
        ) : null}
      </Card> : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => save("draft")} disabled={pending}>{status === "published" || status === "closed" ? t("admin.save_changes") : t("admin.save_draft")}</Button>
        {status !== "published" && status !== "closed" ? (
          isOrg && !org?.can_publish
            ? <Button onClick={() => save("review")} disabled={pending}>{t("org.submit_for_review")}</Button>
            : <Button onClick={() => save("publish")} disabled={pending}>{t("admin.publish")}</Button>
        ) : null}
      </div>
      {status !== "published" && status !== "closed" ? <p className="text-end text-xs text-muted">{isOrg && !org?.can_publish ? t("org.review_note") : t("admin.publish_note")}</p> : null}
    </form>
  );
}
