"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2 } from "lucide-react";
import { saveInvestorAccount, type InvestorAccountState } from "@/lib/actions/investor-account";
import { INVESTOR_GEOGRAPHIES, INVESTOR_INSTRUMENTS, INVESTOR_KINDS, INVESTOR_ROUNDS, type InvestorAccount } from "@/lib/investor-account";
import { CURRENCIES } from "@/lib/investor";
import { useLang } from "@/lib/use-lang";
import type { CountryOption } from "@/lib/i18n";
import type { Sector } from "@/lib/types";
import { Button } from "../ui/button";
import { Alert } from "../ui/card";
import { Checkbox, ChoiceGroup, Field, Input, Select, Textarea } from "../ui/form";

/** The investor's own profile: who they are and what they invest in. Most of it is optional. */
export function InvestorProfileForm({ initial, countries, sectors, defaultEmail }: {
  initial: InvestorAccount | null;
  countries: CountryOption[];
  sectors: Sector[];
  defaultEmail?: string | null;
}) {
  const t = useTranslations();
  const tr = t as unknown as (key: string, values?: Record<string, string | number>) => string;
  const locale = useLang();
  const [state, action, pending] = useActionState<InvestorAccountState, FormData>(saveInvestorAccount, null);
  const [rounds, setRounds] = useState<string[]>(initial?.rounds ?? []);
  const [sectorPicks, setSectorPicks] = useState<string[]>(initial?.sectors ?? []);
  const [geos, setGeos] = useState<string[]>(initial?.geographies ?? []);
  const [instruments, setInstruments] = useState<string[]>(initial?.instruments ?? []);
  const [consent, setConsent] = useState(false);

  if (state?.ok && state.created) {
    return (
      <div className="space-y-4 text-center" role="status">
        <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden="true" />
        <h2 className="text-xl font-bold">{t("investorAccount.form.done_title")}</h2>
        <p className="text-muted">{t("investorAccount.form.done_body")}</p>
        <Link href={`/${locale}/investor`} className="inline-block font-semibold text-primary underline-offset-4 hover:underline">{t("investorAccount.form.done_cta")}</Link>
      </div>
    );
  }

  const err = (k: string) => (state?.errors?.[k] ? tr(state.errors[k]) : null);
  const optional = t("common.optional");
  const geoOptions = INVESTOR_GEOGRAPHIES.map((c) => ({ value: c, label: countries.find((o) => o.value === c)?.label ?? c }));
  const v = (k: keyof InvestorAccount) => {
    const x = initial?.[k];
    return x === null || x === undefined ? "" : String(x);
  };
  return (
    <form action={action} className="space-y-8" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {initial ? <input type="hidden" name="existing" value="1" /> : null}
      {state?.ok ? <Alert tone="success">{t("investorAccount.form.saved")}</Alert> : null}
      {state?.message ? <Alert tone="danger">{tr(state.message)}</Alert> : null}
      {state?.errors ? <Alert tone="danger">{t("investorAccount.form.fix_errors")}</Alert> : null}

      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">{t("investorAccount.form.section_who")}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="display_name" label={t("investorAccount.fields.display_name")} required error={err("display_name")}>
            {(a) => <Input {...a} name="display_name" defaultValue={v("display_name")} maxLength={120} autoComplete="name" />}
          </Field>
          <Field id="kind" label={t("investorAccount.fields.kind")} required error={err("kind")}>
            {(a) => (
              <Select {...a} name="kind" defaultValue={v("kind")}>
                <option value="" disabled>{t("common.choose")}</option>
                {INVESTOR_KINDS.map((k) => <option key={k} value={k}>{t(`investorAccount.kinds.${k}`)}</option>)}
              </Select>
            )}
          </Field>
          <Field id="firm_name" label={t("investorAccount.fields.firm_name")} optionalLabel={optional} error={err("firm_name")}>
            {(a) => <Input {...a} name="firm_name" defaultValue={v("firm_name")} maxLength={160} autoComplete="organization" />}
          </Field>
          <Field id="title" label={t("investorAccount.fields.title")} optionalLabel={optional} error={err("title")}>
            {(a) => <Input {...a} name="title" defaultValue={v("title")} maxLength={120} autoComplete="organization-title" />}
          </Field>
          <Field id="country" label={t("investorAccount.fields.country")} required error={err("country")}>
            {(a) => (
              <Select {...a} name="country" defaultValue={v("country") || "EG"}>
                {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </Select>
            )}
          </Field>
          <Field id="city" label={t("investorAccount.fields.city")} optionalLabel={optional} error={err("city")}>
            {(a) => <Input {...a} name="city" defaultValue={v("city")} maxLength={80} autoComplete="address-level2" />}
          </Field>
          <Field id="website" label={t("investorAccount.fields.website")} optionalLabel={optional} error={err("website")}>
            {(a) => <Input {...a} name="website" defaultValue={v("website")} type="url" inputMode="url" dir="ltr" placeholder="https://" />}
          </Field>
          <Field id="linkedin_url" label={t("investorAccount.fields.linkedin_url")} optionalLabel={optional} error={err("linkedin_url")}>
            {(a) => <Input {...a} name="linkedin_url" defaultValue={v("linkedin_url")} type="url" inputMode="url" dir="ltr" placeholder="https://linkedin.com/in/" />}
          </Field>
          <Field id="contact_email" label={t("investorAccount.fields.contact_email")} hint={t("investorAccount.hints.contact_email")} required error={err("contact_email")}>
            {(a) => <Input {...a} name="contact_email" defaultValue={v("contact_email") || defaultEmail || ""} type="email" dir="ltr" autoComplete="email" />}
          </Field>
          <Field id="phone" label={t("investorAccount.fields.phone")} optionalLabel={optional} error={err("phone")}>
            {(a) => <Input {...a} name="phone" defaultValue={v("phone")} type="tel" dir="ltr" autoComplete="tel" />}
          </Field>
        </div>
        <Field id="bio" label={t("investorAccount.fields.bio")} optionalLabel={optional} error={err("bio")}>
          {(a) => <Textarea {...a} name="bio" defaultValue={v("bio")} maxLength={1500} rows={3} />}
        </Field>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">{t("investorAccount.form.section_focus")}</legend>
        <p className="text-sm text-muted">{t("investorAccount.form.focus_note")}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="ticket_currency" label={t("investorAccount.fields.ticket_currency")} error={err("ticket_currency")}>
            {(a) => (
              <Select {...a} name="ticket_currency" defaultValue={v("ticket_currency") || "USD"}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            )}
          </Field>
          <Field id="ticket_min" label={t("investorAccount.fields.ticket_min")} optionalLabel={optional} error={err("ticket_min")}>
            {(a) => <Input {...a} name="ticket_min" defaultValue={v("ticket_min")} inputMode="decimal" dir="ltr" />}
          </Field>
          <Field id="ticket_max" label={t("investorAccount.fields.ticket_max")} optionalLabel={optional} error={err("ticket_max")}>
            {(a) => <Input {...a} name="ticket_max" defaultValue={v("ticket_max")} inputMode="decimal" dir="ltr" />}
          </Field>
        </div>
        <ChoiceGroup name="rounds" legend={t("investorAccount.fields.rounds")} optionalLabel={optional} error={err("rounds")}
          options={INVESTOR_ROUNDS.map((r) => ({ value: r, label: t(`investorAccount.rounds.${r}`) }))} value={rounds} onChange={setRounds} />
        <ChoiceGroup name="sectors" legend={t("investorAccount.fields.sectors")} hint={t("investorAccount.hints.sectors")} optionalLabel={optional} error={err("sectors")} max={12}
          options={sectors.map((s) => ({ value: s.slug, label: locale === "ar" ? s.name_ar : s.name_en }))} value={sectorPicks} onChange={setSectorPicks} />
        <ChoiceGroup name="geographies" legend={t("investorAccount.fields.geographies")} optionalLabel={optional} error={err("geographies")}
          options={geoOptions} value={geos} onChange={setGeos} />
        <ChoiceGroup name="instruments" legend={t("investorAccount.fields.instruments")} optionalLabel={optional} error={err("instruments")}
          options={INVESTOR_INSTRUMENTS.map((r) => ({ value: r, label: t(`investorAccount.instruments.${r}`) }))} value={instruments} onChange={setInstruments} />
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">{t("investorAccount.form.section_track")}</legend>
        <Field id="investments_count" label={t("investorAccount.fields.investments_count")} optionalLabel={optional} error={err("investments_count")} className="max-w-xs">
          {(a) => <Input {...a} name="investments_count" defaultValue={v("investments_count")} inputMode="numeric" dir="ltr" />}
        </Field>
        <Field id="portfolio" label={t("investorAccount.fields.portfolio")} hint={t("investorAccount.hints.portfolio")} optionalLabel={optional} error={err("portfolio")}>
          {(a) => <Textarea {...a} name="portfolio" defaultValue={v("portfolio")} maxLength={1500} rows={3} />}
        </Field>
        <Field id="thesis" label={t("investorAccount.fields.thesis")} hint={t("investorAccount.hints.thesis")} optionalLabel={optional} error={err("thesis")}>
          {(a) => <Textarea {...a} name="thesis" defaultValue={v("thesis")} maxLength={1500} rows={3} />}
        </Field>
      </fieldset>

      {initial ? null : (
        <div className="space-y-1">
          <Checkbox id="consent" label={t("investorAccount.form.consent")} hint={t("investorAccount.form.consent_hint")} checked={consent} onChange={setConsent} />
          {err("consent") ? <p className="text-sm font-medium text-danger">{err("consent")}</p> : null}
        </div>
      )}

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {pending ? t("common.saving") : initial ? t("common.save_changes") : t("investorAccount.form.submit")}
      </Button>
    </form>
  );
}
