"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useLang } from "@/lib/use-lang";
import { X } from "lucide-react";
import {
  BUSINESS_MODELS, COUNTRIES, FUNDING_BANDS, LANGUAGES, LEGAL_STATUSES, NEEDS, REVENUE_BANDS, STAGES, TEAM_SIZES,
} from "@/lib/taxonomy";
import { STEP_FIELDS, STEP_SCHEMAS, fieldStep, flattenErrors, type FieldErrors } from "@/lib/validation/company";
import { fluffIssue, wordCount, MIN_WORDS } from "@/lib/validation/fluff";
import { completeness, MATCHING_THRESHOLD } from "@/lib/completeness";
import { saveCompany, saveDraft } from "@/lib/actions/founder";
import { browserClient } from "@/lib/supabase/browser";
import { track } from "@/lib/analytics";
import type { Sector } from "@/lib/types";
import { Button } from "../ui/button";
import { Checkbox, ChoiceGroup, Field, Input, Select, Textarea } from "../ui/form";
import { Alert, Card } from "../ui/card";

type Values = Record<string, unknown>;
type Step = 1 | 2 | 3;

const DEFAULTS: Values = {
  company_name: "", logo_url: null, website: "", country: "", city: "", founded_year: "", legal_status: "",
  registration_country: "", team_size: "", one_liner: "", sectors: [], business_model: [], stage: "",
  customer_description: "", target_markets: [], revenue_status: "", funding_raised: "", currently_raising: undefined,
  needs: [], needs_detail: "", what_we_offer: "", languages: [], founder_name: "", founder_role: "", contact_email: "",
  phone: "", is_public: true, allow_contact: true, consent_opportunity_emails: true, consent_company_matches: true,
  consent_privacy: false,
};

const STORAGE_KEY = "company-draft-v1";

function countryNames(locale: string) {
  const dn = new Intl.DisplayNames([locale], { type: "region" });
  return COUNTRIES.map((c) => ({ value: c, label: dn.of(c) ?? c })).sort((a, b) => a.label.localeCompare(b.label, locale));
}

export function CompanyForm({
  mode, userId, sectors, initial, draftStep, defaultEmail,
}: {
  mode: "create" | "update";
  userId: string;
  sectors: Sector[];
  initial?: Values | null;
  draftStep?: number;
  defaultEmail?: string | null;
}) {
  const t = useTranslations();
  const locale = useLang();
  const [values, setValues] = useState<Values>(() => ({ ...DEFAULTS, contact_email: defaultEmail ?? "", ...(initial ?? {}) }));
  const [step, setStep] = useState<Step>(mode === "create" ? ((Math.min(Math.max(draftStep ?? 1, 1), 3) as Step)) : 1);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const summaryRef = useRef<HTMLDivElement>(null);
  const countries = useMemo(() => countryNames(locale), [locale]);

  // Restore an unsent local draft (covers a refresh before the first server autosave).
  useEffect(() => {
    if (mode !== "create" || initial) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { owner: string; values: Values; step: Step };
        if (parsed.owner === userId) {
          // Restoring client-only storage after hydration; reading it during render would mismatch the server HTML.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setValues((v) => ({ ...v, ...parsed.values }));
          setStep(parsed.step);
        }
      }
    } catch {
      // ignore a corrupt draft
    }
  }, [mode, initial, userId]);

  useEffect(() => {
    if (mode !== "create") return;
    const id = setTimeout(() => localStorage.setItem(STORAGE_KEY, JSON.stringify({ owner: userId, values, step })), 400);
    return () => clearTimeout(id);
  }, [mode, values, step, userId]);

  const set = (name: string) => (value: unknown) => {
    setValues((v) => ({ ...v, [name]: value }));
    setSaved(false);
    if (errors[name]) setErrors((e) => ({ ...e, [name]: "" }));
  };
  const str = (name: string) => (typeof values[name] === "string" ? (values[name] as string) : values[name] == null ? "" : String(values[name]));
  const arr = (name: string) => (Array.isArray(values[name]) ? (values[name] as string[]) : []);
  const err = (name: string) => (errors[name] ? t(errors[name] as never) : null);
  const optional = t("common.optional");

  function focusFirst(errs: FieldErrors) {
    const first = Object.keys(errs).find((k) => errs[k]);
    if (!first) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(first) ?? document.querySelector<HTMLElement>(`#field-${first} input, #field-${first} select, #field-${first} textarea`);
      el?.focus();
      summaryRef.current?.scrollIntoView({ block: "nearest" });
    });
  }

  function validate(steps: Step[]) {
    const out: FieldErrors = {};
    for (const s of steps) {
      const r = STEP_SCHEMAS[s].safeParse(values);
      if (!r.success) Object.assign(out, flattenErrors(r.error));
    }
    return out;
  }

  function next() {
    const errs = validate([step]);
    setErrors(errs);
    if (Object.keys(errs).length) return focusFirst(errs);
    track("onboarding_step_completed", { step });
    const target = (step + 1) as Step;
    start(async () => {
      await saveDraft(target, values).catch(() => undefined);
    });
    setStep(target);
    requestAnimationFrame(() => document.getElementById("step-heading")?.focus());
  }

  function submit() {
    const steps: Step[] = mode === "create" ? [1, 2, 3] : [1, 2, 3];
    const errs = validate(steps);
    if (mode === "update") delete errs.consent_privacy;
    setErrors(errs);
    if (Object.keys(errs).length) {
      if (mode === "create") setStep(fieldStep(Object.keys(errs)[0]));
      return focusFirst(errs);
    }
    start(async () => {
      const r = await saveCompany({ locale, mode, values });
      if (r?.errors) {
        setErrors(r.errors);
        if (mode === "create") setStep(fieldStep(Object.keys(r.errors)[0]));
        focusFirst(r.errors);
      } else if (r?.message) {
        setMessage(r.message);
      } else if (r?.ok) {
        setSaved(true);
        setMessage(null);
        track("company_updated");
      }
      if (mode === "create" && !r?.errors && !r?.message) {
        localStorage.removeItem(STORAGE_KEY);
        track("onboarding_completed");
      }
    });
  }

  async function uploadLogo(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setErrors((e) => ({ ...e, logo_url: "validation.logo_type" }));
    if (file.size > 1024 * 1024) return setErrors((e) => ({ ...e, logo_url: "validation.logo_size" }));
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${userId}/logo-${crypto.randomUUID()}.${ext}`;
    const supabase = browserClient();
    const { error } = await supabase.storage.from("logos").upload(path, file, { contentType: file.type, upsert: false });
    if (error) return setErrors((e) => ({ ...e, logo_url: "validation.logo_upload" }));
    set("logo_url")(supabase.storage.from("logos").getPublicUrl(path).data.publicUrl);
  }

  const showStep = (s: Step) => mode === "update" || step === s;
  const errorCount = Object.values(errors).filter(Boolean).length;
  const pct = completeness(values as never).percent;

  const fluffHint = (name: "one_liner" | "customer_description") => {
    const text = str(name);
    if (!text) return null;
    const issue = fluffIssue(text);
    const words = wordCount(text);
    if (!issue) return <span className="text-success">{t("company.fluff_ok", { words })}</span>;
    if (issue.issue === "too_short") return <span className="text-warning">{t("company.fluff_short_live", { words, min: MIN_WORDS })}</span>;
    return <span className="text-warning">{t("company.fluff_phrase_live", { phrase: issue.phrase ?? "" })}</span>;
  };

  const examples = (name: "one_liner" | "customer_description") => (
    <details className="text-sm">
      <summary className="cursor-pointer font-semibold text-primary">{t("company.see_examples")}</summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-success/30 bg-success-soft p-3"><p className="font-semibold">{t("company.good_example")}</p><p>{t(`company.examples.${name}_good`)}</p></div>
        <div className="rounded-lg border border-danger/30 bg-danger-soft p-3"><p className="font-semibold">{t("company.bad_example")}</p><p>{t(`company.examples.${name}_bad`)}</p></div>
      </div>
    </details>
  );

  const stepTitles = { 1: t("onboarding.step1_title"), 2: t("onboarding.step2_title"), 3: t("onboarding.step3_title") };

  return (
    <div className="space-y-6">
      {mode === "create" ? (
        <nav aria-label={t("onboarding.progress")}>
          <ol className="grid grid-cols-3 gap-2">
            {([1, 2, 3] as Step[]).map((s) => (
              <li key={s} aria-current={s === step ? "step" : undefined}
                className={`rounded-lg border px-3 py-2 text-sm ${s === step ? "border-primary bg-primary-soft font-semibold text-primary-strong" : s < step ? "border-line bg-surface text-ink" : "border-line bg-surface text-muted"}`}>
                <span className="block text-xs">{t("onboarding.step_of", { step: s, total: 3 })}</span>
                {stepTitles[s]}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      <div ref={summaryRef}>
        {errorCount ? (
          <Alert tone="danger" title={t("company.error_summary", { count: errorCount })}>
            <ul className="list-disc ps-5">
              {Object.entries(errors).filter(([, v]) => v).map(([k, v]) => (
                <li key={k}><a href={`#field-${k}`} className="underline">{t(`company.fields.${k}` as never)}</a>: {t(v as never)}</li>
              ))}
            </ul>
          </Alert>
        ) : null}
        {message ? <Alert tone="danger">{t(message as never)}</Alert> : null}
        {saved ? <Alert tone="success">{t("company.saved")}</Alert> : null}
      </div>

      <form noValidate onSubmit={(e) => { e.preventDefault(); if (mode === "create" && step < 3) next(); else submit(); }} className="space-y-6">
        {showStep(1) ? (
          <Card className="space-y-5">
            <h2 id={mode === "create" ? "step-heading" : undefined} tabIndex={-1} className="text-lg font-bold">{stepTitles[1]}</h2>
            <Field id="company_name" label={t("company.fields.company_name")} error={err("company_name")} required>
              {(a) => <Input {...a} value={str("company_name")} onChange={(e) => set("company_name")(e.target.value)} autoComplete="organization" maxLength={100} />}
            </Field>
            <div id="field-logo_url" className="space-y-1.5">
              <label htmlFor="logo_url" className="block text-sm font-semibold">{t("company.fields.logo_url")} <span className="text-xs font-normal text-muted">({optional})</span></label>
              <p id="logo_url-hint" className="text-sm text-muted">{t("company.hints.logo_url")}</p>
              <div className="flex items-center gap-3">
                {values.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={String(values.logo_url)} alt={t("company.logo_preview")} className="size-14 rounded-lg border border-line object-contain" />
                ) : null}
                <input id="logo_url" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby={`logo_url-hint${errors.logo_url ? " logo_url-error" : ""}`}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) start(() => uploadLogo(f)); }} className="text-sm file:me-3 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:py-2 file:font-semibold" />
                {values.logo_url ? <Button variant="ghost" size="sm" onClick={() => set("logo_url")(null)}>{t("common.remove")}</Button> : null}
              </div>
              {errors.logo_url ? <p id="logo_url-error" className="text-sm font-medium text-danger">{t(errors.logo_url as never)}</p> : null}
            </div>
            <Field id="website" label={t("company.fields.website")} hint={t("company.hints.website")} error={err("website")} optionalLabel={optional}>
              {(a) => <Input {...a} value={str("website")} onChange={(e) => set("website")(e.target.value)} type="url" inputMode="url" dir="ltr" placeholder="example.com" />}
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="country" label={t("company.fields.country")} error={err("country")} required>
                {(a) => (
                  <Select {...a} value={str("country")} onChange={(e) => set("country")(e.target.value)}>
                    <option value="">{t("common.choose")}</option>
                    {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </Select>
                )}
              </Field>
              <Field id="city" label={t("company.fields.city")} error={err("city")} optionalLabel={optional}>
                {(a) => <Input {...a} value={str("city")} onChange={(e) => set("city")(e.target.value)} autoComplete="address-level2" />}
              </Field>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="founded_year" label={t("company.fields.founded_year")} error={err("founded_year")} optionalLabel={optional}>
                {(a) => <Input {...a} value={str("founded_year")} onChange={(e) => set("founded_year")(e.target.value)} inputMode="numeric" dir="ltr" maxLength={4} placeholder="2024" />}
              </Field>
              <Field id="team_size" label={t("company.fields.team_size")} error={err("team_size")} required>
                {(a) => (
                  <Select {...a} value={str("team_size")} onChange={(e) => set("team_size")(e.target.value)}>
                    <option value="">{t("common.choose")}</option>
                    {TEAM_SIZES.map((v) => <option key={v} value={v}>{t(`enums.team_size.${v}`)}</option>)}
                  </Select>
                )}
              </Field>
            </div>
            <ChoiceGroup name="legal_status" type="radio" legend={t("company.fields.legal_status")} error={err("legal_status")} required
              options={LEGAL_STATUSES.map((v) => ({ value: v, label: t(`enums.legal_status.${v}`) }))}
              value={str("legal_status") ? [str("legal_status")] : []} onChange={(v) => set("legal_status")(v[0])} />
            {values.legal_status === "registered" ? (
              <Field id="registration_country" label={t("company.fields.registration_country")} error={err("registration_country")} required>
                {(a) => (
                  <Select {...a} value={str("registration_country")} onChange={(e) => set("registration_country")(e.target.value)}>
                    <option value="">{t("common.choose")}</option>
                    {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </Select>
                )}
              </Field>
            ) : null}
          </Card>
        ) : null}

        {showStep(2) ? (
          <Card className="space-y-5">
            <h2 id={mode === "create" ? "step-heading" : undefined} tabIndex={-1} className="text-lg font-bold">{stepTitles[2]}</h2>
            <Field id="one_liner" label={t("company.fields.one_liner")} hint={<>{t("company.hints.one_liner")} {fluffHint("one_liner")}</>} error={err("one_liner")} required>
              {(a) => <Textarea {...a} value={str("one_liner")} onChange={(e) => set("one_liner")(e.target.value)} maxLength={140} rows={2} />}
            </Field>
            {examples("one_liner")}
            <ChoiceGroup name="sectors" legend={t("company.fields.sectors")} hint={t("company.hints.sectors")} error={err("sectors")} max={3} required
              options={sectors.map((s) => ({ value: s.slug, label: locale === "ar" ? s.name_ar : s.name_en }))} value={arr("sectors")} onChange={set("sectors")} />
            <ChoiceGroup name="business_model" legend={t("company.fields.business_model")} hint={t("company.hints.business_model")} error={err("business_model")} max={2} required
              options={BUSINESS_MODELS.map((v) => ({ value: v, label: t(`enums.business_model.${v}`) }))} value={arr("business_model")} onChange={set("business_model")} />
            <ChoiceGroup name="stage" type="radio" legend={t("company.fields.stage")} error={err("stage")} required columns
              options={STAGES.map((v) => ({ value: v, label: `${t(`enums.stage.${v}`)} — ${t(`enums.stage_hint.${v}`)}` }))}
              value={str("stage") ? [str("stage")] : []} onChange={(v) => set("stage")(v[0])} />
            <Field id="customer_description" label={t("company.fields.customer_description")} hint={<>{t("company.hints.customer_description")} {fluffHint("customer_description")}</>} error={err("customer_description")} required>
              {(a) => <Textarea {...a} value={str("customer_description")} onChange={(e) => set("customer_description")(e.target.value)} maxLength={200} rows={3} />}
            </Field>
            {examples("customer_description")}
            <CountryPicker id="target_markets" label={t("company.fields.target_markets")} hint={t("company.hints.target_markets")} error={err("target_markets")}
              countries={countries} value={arr("target_markets")} onChange={set("target_markets")} max={5} />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="revenue_status" label={t("company.fields.revenue_status")} hint={t("company.hints.revenue_status")} error={err("revenue_status")} required>
                {(a) => (
                  <Select {...a} value={str("revenue_status")} onChange={(e) => set("revenue_status")(e.target.value)}>
                    <option value="">{t("common.choose")}</option>
                    {REVENUE_BANDS.map((v) => <option key={v} value={v}>{t(`enums.revenue_band.${v}`)}</option>)}
                  </Select>
                )}
              </Field>
              <Field id="funding_raised" label={t("company.fields.funding_raised")} hint={t("company.hints.funding_raised")} error={err("funding_raised")} required>
                {(a) => (
                  <Select {...a} value={str("funding_raised")} onChange={(e) => set("funding_raised")(e.target.value)}>
                    <option value="">{t("common.choose")}</option>
                    {FUNDING_BANDS.map((v) => <option key={v} value={v}>{t(`enums.funding_band.${v}`)}</option>)}
                  </Select>
                )}
              </Field>
            </div>
            <ChoiceGroup name="currently_raising" type="radio" legend={t("company.fields.currently_raising")} error={err("currently_raising")} required
              options={[{ value: "yes", label: t("common.yes") }, { value: "no", label: t("common.no") }]}
              value={values.currently_raising === true ? ["yes"] : values.currently_raising === false ? ["no"] : []}
              onChange={(v) => set("currently_raising")(v[0] === "yes")} />
          </Card>
        ) : null}

        {showStep(3) ? (
          <Card className="space-y-5">
            <h2 id={mode === "create" ? "step-heading" : undefined} tabIndex={-1} className="text-lg font-bold">{stepTitles[3]}</h2>
            <ChoiceGroup name="needs" legend={t("company.fields.needs")} hint={t("company.hints.needs")} error={err("needs")} max={4} required
              options={NEEDS.map((v) => ({ value: v, label: t(`enums.need.${v}`) }))} value={arr("needs")} onChange={set("needs")} />
            <Field id="needs_detail" label={t("company.fields.needs_detail")} hint={t("company.hints.needs_detail")} error={err("needs_detail")} optionalLabel={optional}>
              {(a) => <Textarea {...a} value={str("needs_detail")} onChange={(e) => set("needs_detail")(e.target.value)} maxLength={300} rows={3} />}
            </Field>
            <Field id="what_we_offer" label={t("company.fields.what_we_offer")} hint={t("company.hints.what_we_offer")} error={err("what_we_offer")} optionalLabel={optional}>
              {(a) => <Textarea {...a} value={str("what_we_offer")} onChange={(e) => set("what_we_offer")(e.target.value)} maxLength={200} rows={2} />}
            </Field>
            <ChoiceGroup name="languages" legend={t("company.fields.languages")} error={err("languages")} required
              options={LANGUAGES.map((v) => ({ value: v, label: t(`enums.language.${v}`) }))} value={arr("languages")} onChange={set("languages")} />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="founder_name" label={t("company.fields.founder_name")} error={err("founder_name")} required>
                {(a) => <Input {...a} value={str("founder_name")} onChange={(e) => set("founder_name")(e.target.value)} autoComplete="name" />}
              </Field>
              <Field id="founder_role" label={t("company.fields.founder_role")} error={err("founder_role")} required>
                {(a) => <Input {...a} value={str("founder_role")} onChange={(e) => set("founder_role")(e.target.value)} autoComplete="organization-title" />}
              </Field>
              <Field id="contact_email" label={t("company.fields.contact_email")} hint={t("company.hints.contact_email")} error={err("contact_email")} required>
                {(a) => <Input {...a} value={str("contact_email")} onChange={(e) => set("contact_email")(e.target.value)} type="email" autoComplete="email" dir="ltr" />}
              </Field>
              <Field id="phone" label={t("company.fields.phone")} hint={t("company.hints.phone")} error={err("phone")} optionalLabel={optional}>
                {(a) => <Input {...a} value={str("phone")} onChange={(e) => set("phone")(e.target.value)} type="tel" autoComplete="tel" dir="ltr" />}
              </Field>
            </div>
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold">{t("company.privacy_choices")}</legend>
              <Checkbox id="is_public" label={t("company.fields.is_public")} hint={t("company.hints.is_public")} checked={values.is_public === true} onChange={set("is_public")} />
              <Checkbox id="allow_contact" label={t("company.fields.allow_contact")} hint={t("company.hints.allow_contact")} checked={values.allow_contact === true} onChange={set("allow_contact")} />
              <Checkbox id="consent_opportunity_emails" label={t("company.fields.consent_opportunity_emails")} hint={t("company.hints.consent_opportunity_emails")} checked={values.consent_opportunity_emails === true} onChange={set("consent_opportunity_emails")} />
              <Checkbox id="consent_company_matches" label={t("company.fields.consent_company_matches")} hint={t("company.hints.consent_company_matches")} checked={values.consent_company_matches === true} onChange={set("consent_company_matches")} />
              {mode === "create" ? (
                <div id="field-consent_privacy">
                  <Checkbox id="consent_privacy" label={t.rich("company.fields.consent_privacy_rich", { link: (c) => <a className="underline" href={`/${locale}/privacy`} target="_blank" rel="noopener">{c}</a> })}
                    checked={values.consent_privacy === true} onChange={set("consent_privacy")} />
                  {errors.consent_privacy ? <p className="mt-1 text-sm font-medium text-danger">{t(errors.consent_privacy as never)}</p> : null}
                </div>
              ) : null}
            </fieldset>
          </Card>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {t("company.completeness_live", { percent: pct })}
            {pct < MATCHING_THRESHOLD ? ` · ${t("company.below_threshold", { threshold: MATCHING_THRESHOLD })}` : ""}
          </p>
          <div className="flex gap-2">
            {mode === "create" && step > 1 ? (
              <Button variant="secondary" onClick={() => setStep((s) => (s - 1) as Step)}>{t("common.back")}</Button>
            ) : null}
            <Button type="submit" disabled={pending}>
              {pending ? t("common.saving") : mode === "create" ? (step < 3 ? t("common.next") : t("onboarding.finish")) : t("common.save_changes")}
            </Button>
          </div>
        </div>
        {mode === "create" ? <p className="text-xs text-muted">{t("onboarding.autosave_note")}</p> : null}
      </form>
    </div>
  );
}

function CountryPicker({ id, label, hint, error, countries, value, onChange, max }: {
  id: string; label: string; hint?: string; error?: string | null; countries: { value: string; label: string }[];
  value: string[]; onChange: (v: string[]) => void; max: number;
}) {
  const t = useTranslations();
  const name = (code: string) => countries.find((c) => c.value === code)?.label ?? code;
  return (
    <Field id={id} label={label} hint={hint} error={error} required>
      {(a) => (
        <div className="space-y-2">
          <Select {...a} value="" disabled={value.length >= max} onChange={(e) => { if (e.target.value && !value.includes(e.target.value)) onChange([...value, e.target.value]); }}>
            <option value="">{value.length >= max ? t("company.max_reached", { max }) : t("company.add_country")}</option>
            {countries.filter((c) => !value.includes(c.value)).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
          {value.length ? (
            <ul className="flex flex-wrap gap-2" aria-label={t("company.selected_markets")}>
              {value.map((c) => (
                <li key={c} className="inline-flex items-center gap-1 rounded-full border border-primary bg-primary-soft py-1 ps-3 pe-1 text-sm text-primary-strong">
                  {name(c)}
                  <button type="button" onClick={() => onChange(value.filter((x) => x !== c))} className="grid size-7 place-items-center rounded-full hover:bg-surface" aria-label={t("company.remove_country", { country: name(c) })}>
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </Field>
  );
}

export { STEP_FIELDS };
