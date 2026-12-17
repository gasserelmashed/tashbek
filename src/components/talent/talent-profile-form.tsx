"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2 } from "lucide-react";
import { saveTalentProfile, type TalentState } from "@/lib/actions/talent";
import { COMPENSATION_TYPES, TALENT_CATEGORIES, WORK_MODES, type TalentProfile } from "@/lib/talent";
import { useLang } from "@/lib/use-lang";
import type { CountryOption } from "@/lib/i18n";
import type { Sector } from "@/lib/types";
import { Button } from "../ui/button";
import { Alert } from "../ui/card";
import { Checkbox, ChoiceGroup, Field, Input, Select, Textarea } from "../ui/form";

/** The talent's own profile: what they do, how many hours, and what share they want. Most of it is optional. */
export function TalentProfileForm({ initial, countries, sectors, defaultEmail, defaultName }: {
  initial: TalentProfile | null;
  countries: CountryOption[];
  sectors: Sector[];
  defaultEmail?: string | null;
  defaultName?: string | null;
}) {
  const t = useTranslations();
  const tr = t as unknown as (key: string, values?: Record<string, string | number>) => string;
  const locale = useLang();
  const [state, action, pending] = useActionState<TalentState, FormData>(saveTalentProfile, null);
  const [comp, setComp] = useState<string[]>(initial?.compensation_types ?? []);
  const [sectorPicks, setSectorPicks] = useState<string[]>(initial?.sectors ?? []);
  const [modes, setModes] = useState<string[]>(initial?.work_modes ?? []);
  const [consent, setConsent] = useState(false);

  if (state?.ok && state.created) {
    return (
      <div className="space-y-4 text-center" role="status">
        <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden="true" />
        <h2 className="text-xl font-bold">{t("talent.form.done_title")}</h2>
        <p className="text-muted">{t("talent.form.done_body")}</p>
        <div className="flex flex-wrap justify-center gap-4">
          <Link href={`/${locale}/talent`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("talent.form.done_cta")}</Link>
          <Link href={`/${locale}/roles`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("talent.form.done_roles")}</Link>
        </div>
      </div>
    );
  }

  const err = (k: string) => (state?.errors?.[k] ? tr(state.errors[k]) : null);
  const optional = t("common.optional");
  const v = (k: keyof TalentProfile) => {
    const x = initial?.[k];
    if (x === null || x === undefined) return "";
    return Array.isArray(x) ? x.join("، ") : String(x);
  };
  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {initial ? <input type="hidden" name="existing" value="1" /> : null}
      {state?.ok ? <Alert tone="success">{t("talent.form.saved")}</Alert> : null}
      {state?.message ? <Alert tone="danger">{tr(state.message)}</Alert> : null}
      {state?.errors ? <Alert tone="danger">{t("talent.form.fix_errors")}</Alert> : null}

      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">{t("talent.form.section_who")}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="display_name" label={t("talent.fields.display_name")} required error={err("display_name")}>
            {(a) => <Input {...a} name="display_name" defaultValue={v("display_name") || defaultName || ""} maxLength={120} autoComplete="name" />}
          </Field>
          <Field id="primary_role" label={t("talent.fields.primary_role")} required error={err("primary_role")}>
            {(a) => (
              <Select {...a} name="primary_role" defaultValue={v("primary_role")}>
                <option value="" disabled>{t("common.choose")}</option>
                {TALENT_CATEGORIES.map((k) => <option key={k} value={k}>{t(`talent.categories.${k}`)}</option>)}
              </Select>
            )}
          </Field>
        </div>
        <Field id="headline" label={t("talent.fields.headline")} hint={t("talent.hints.headline")} optionalLabel={optional} error={err("headline")}>
          {(a) => <Input {...a} name="headline" defaultValue={v("headline")} maxLength={140} />}
        </Field>
        <Field id="skills" label={t("talent.fields.skills")} hint={t("talent.hints.skills")} optionalLabel={optional} error={err("skills")}>
          {(a) => <Input {...a} name="skills" defaultValue={v("skills")} maxLength={800} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="experience_years" label={t("talent.fields.experience_years")} optionalLabel={optional} error={err("experience_years")}>
            {(a) => <Input {...a} name="experience_years" defaultValue={v("experience_years")} inputMode="numeric" dir="ltr" />}
          </Field>
          <Field id="availability_hours" label={t("talent.fields.availability_hours")} hint={t("talent.hints.availability_hours")} optionalLabel={optional} error={err("availability_hours")}>
            {(a) => <Input {...a} name="availability_hours" defaultValue={v("availability_hours")} inputMode="numeric" dir="ltr" />}
          </Field>
        </div>
        <Field id="bio" label={t("talent.fields.bio")} optionalLabel={optional} error={err("bio")}>
          {(a) => <Textarea {...a} name="bio" defaultValue={v("bio")} maxLength={1500} rows={4} />}
        </Field>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">{t("talent.form.section_share")}</legend>
        <p className="text-sm text-muted">{t("talent.form.share_note")}</p>
        <ChoiceGroup name="compensation_types" legend={t("talent.fields.compensation_types")} optionalLabel={optional} error={err("compensation_types")}
          options={COMPENSATION_TYPES.map((c) => ({ value: c, label: t(`talent.compensation.${c}`) }))} value={comp} onChange={setComp} />
        <Field id="expectations" label={t("talent.fields.expectations")} hint={t("talent.hints.expectations")} optionalLabel={optional} error={err("expectations")}>
          {(a) => <Textarea {...a} name="expectations" defaultValue={v("expectations")} maxLength={600} rows={2} />}
        </Field>
        <ChoiceGroup name="sectors" legend={t("talent.fields.sectors")} optionalLabel={optional} error={err("sectors")} max={12}
          options={sectors.map((s) => ({ value: s.slug, label: locale === "ar" ? s.name_ar : s.name_en }))} value={sectorPicks} onChange={setSectorPicks} />
        <ChoiceGroup name="work_modes" legend={t("talent.fields.work_modes")} optionalLabel={optional} error={err("work_modes")}
          options={WORK_MODES.map((m) => ({ value: m, label: t(`talent.work_modes.${m}`) }))} value={modes} onChange={setModes} />
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">{t("talent.form.section_contact")}</legend>
        <p className="text-sm text-muted">{t("talent.form.contact_note")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="country" label={t("talent.fields.country")} required error={err("country")}>
            {(a) => (
              <Select {...a} name="country" defaultValue={v("country") || "EG"}>
                {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </Select>
            )}
          </Field>
          <Field id="city" label={t("talent.fields.city")} optionalLabel={optional} error={err("city")}>
            {(a) => <Input {...a} name="city" defaultValue={v("city")} maxLength={80} autoComplete="address-level2" />}
          </Field>
          <Field id="contact_email" label={t("talent.fields.contact_email")} required error={err("contact_email")}>
            {(a) => <Input {...a} name="contact_email" defaultValue={v("contact_email") || defaultEmail || ""} type="email" dir="ltr" autoComplete="email" />}
          </Field>
          <Field id="phone" label={t("talent.fields.phone")} optionalLabel={optional} error={err("phone")}>
            {(a) => <Input {...a} name="phone" defaultValue={v("phone")} type="tel" dir="ltr" autoComplete="tel" />}
          </Field>
          <Field id="linkedin_url" label={t("talent.fields.linkedin_url")} optionalLabel={optional} error={err("linkedin_url")}>
            {(a) => <Input {...a} name="linkedin_url" defaultValue={v("linkedin_url")} type="url" inputMode="url" dir="ltr" placeholder="https://linkedin.com/in/" />}
          </Field>
          <Field id="portfolio_url" label={t("talent.fields.portfolio_url")} optionalLabel={optional} error={err("portfolio_url")}>
            {(a) => <Input {...a} name="portfolio_url" defaultValue={v("portfolio_url")} type="url" inputMode="url" dir="ltr" placeholder="https://" />}
          </Field>
          <Field id="github_url" label={t("talent.fields.github_url")} optionalLabel={optional} error={err("github_url")}>
            {(a) => <Input {...a} name="github_url" defaultValue={v("github_url")} type="url" inputMode="url" dir="ltr" placeholder="https://github.com/" />}
          </Field>
        </div>
      </fieldset>

      <Checkbox id="is_open" label={t("talent.fields.is_open")} hint={t("talent.hints.is_open")} defaultChecked={initial ? initial.is_open : true} />

      {initial ? null : (
        <div className="space-y-1">
          <Checkbox id="consent" label={t("talent.form.consent")} hint={t("talent.form.consent_hint")} checked={consent} onChange={setConsent} />
          {err("consent") ? <p className="text-sm font-medium text-danger">{err("consent")}</p> : null}
        </div>
      )}

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {pending ? t("common.saving") : initial ? t("common.save_changes") : t("talent.form.submit")}
      </Button>
    </form>
  );
}
