"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2 } from "lucide-react";
import { submitOrgApplication, type JoinState } from "@/lib/actions/onboarding";
import { useLang } from "@/lib/use-lang";
import { ORG_KINDS } from "@/lib/types";
import type { CountryOption } from "@/lib/i18n";
import { track } from "@/lib/analytics";
import { Button } from "../ui/button";
import { Alert } from "../ui/card";
import { Field, Input, Select, Textarea } from "../ui/form";

/** The public "join as an accelerator / incubator" application. */
export function JoinForm({ countries, defaultEmail }: { countries: CountryOption[]; defaultEmail?: string | null }) {
  const t = useTranslations();
  const tr = t as unknown as (key: string) => string;
  const locale = useLang();
  const [state, action, pending] = useActionState<JoinState, FormData>(submitOrgApplication, null);
  useEffect(() => {
    if (state?.ok) track("org_application_submitted");
  }, [state]);

  if (state?.ok) {
    return (
      <div className="space-y-4 text-center" role="status">
        <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden="true" />
        <h2 className="text-xl font-bold">{t("join.done_title")}</h2>
        <p className="text-muted">{state.email ? t("join.done_body", { email: state.email }) : t("join.done_body_short")}</p>
        <Link href={`/${locale}/opportunities`} className="inline-block font-semibold text-primary underline-offset-4 hover:underline">{t("join.done_browse")}</Link>
      </div>
    );
  }

  const err = (k: string) => (state?.errors?.[k] ? tr(state.errors[k]) : null);
  const optional = t("common.optional");
  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {/* Honeypot: hidden from people and assistive tech. */}
      <div aria-hidden="true" className="absolute -start-[9999px] h-0 w-0 overflow-hidden">
        <label>Fax<input name="fax" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {state?.message ? <Alert tone="danger">{tr(state.message)}</Alert> : null}
      {state?.errors ? <Alert tone="danger">{t("join.fix_errors")}</Alert> : null}

      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">{t("join.section_org")}</legend>
        <Field id="org_name" label={t("join.fields.org_name")} required error={err("org_name")}>
          {(a) => <Input {...a} name="org_name" autoComplete="organization" maxLength={160} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="kind" label={t("join.fields.kind")} required error={err("kind")}>
            {(a) => (
              <Select {...a} name="kind" defaultValue="">
                <option value="" disabled>{t("join.choose")}</option>
                {ORG_KINDS.map((k) => <option key={k} value={k}>{t(`enums.org_kind.${k}`)}</option>)}
              </Select>
            )}
          </Field>
          <Field id="website" label={t("join.fields.website")} optionalLabel={optional} error={err("website")}>
            {(a) => <Input {...a} name="website" type="url" inputMode="url" dir="ltr" placeholder="https://" autoComplete="url" />}
          </Field>
          <Field id="country" label={t("join.fields.country")} required error={err("country")}>
            {(a) => (
              <Select {...a} name="country" defaultValue="EG">
                {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </Select>
            )}
          </Field>
          <Field id="city" label={t("join.fields.city")} optionalLabel={optional} error={err("city")}>
            {(a) => <Input {...a} name="city" maxLength={80} autoComplete="address-level2" />}
          </Field>
        </div>
        <Field id="description" label={t("join.fields.description")} hint={t("join.hints.description")} required error={err("description")}>
          {(a) => <Textarea {...a} name="description" minLength={20} maxLength={1000} rows={4} />}
        </Field>
        <Field id="programs" label={t("join.fields.programs")} hint={t("join.hints.programs")} optionalLabel={optional} error={err("programs")}>
          {(a) => <Textarea {...a} name="programs" maxLength={1000} rows={3} />}
        </Field>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-lg font-bold">{t("join.section_contact")}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="contact_name" label={t("join.fields.contact_name")} required error={err("contact_name")}>
            {(a) => <Input {...a} name="contact_name" autoComplete="name" maxLength={120} />}
          </Field>
          <Field id="contact_role" label={t("join.fields.contact_role")} optionalLabel={optional} error={err("contact_role")}>
            {(a) => <Input {...a} name="contact_role" autoComplete="organization-title" maxLength={120} />}
          </Field>
          <Field id="contact_email" label={t("join.fields.contact_email")} hint={t("join.hints.contact_email")} required error={err("contact_email")}>
            {(a) => <Input {...a} name="contact_email" type="email" inputMode="email" dir="ltr" autoComplete="email" placeholder="name@organization.com" defaultValue={defaultEmail ?? undefined} />}
          </Field>
          <Field id="contact_phone" label={t("join.fields.contact_phone")} optionalLabel={optional} error={err("contact_phone")}>
            {(a) => <Input {...a} name="contact_phone" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" maxLength={40} />}
          </Field>
        </div>
      </fieldset>

      <div className="space-y-1">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent" className="mt-0.5 size-5 shrink-0 accent-primary" aria-invalid={err("consent") ? true : undefined} />
          <span>{t.rich("join.consent", {
            terms: (c) => <Link className="font-semibold text-primary underline" href={`/${locale}/terms`} target="_blank">{c}</Link>,
            privacy: (c) => <Link className="font-semibold text-primary underline" href={`/${locale}/privacy`} target="_blank">{c}</Link>,
          })}</span>
        </label>
        {err("consent") ? <p className="text-sm font-medium text-danger">{err("consent")}</p> : null}
      </div>

      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending} aria-busy={pending}>
        {pending ? <><Loader2 className="size-4 animate-spin" aria-hidden="true" />{t("common.sending")}</> : t("join.submit")}
      </Button>
    </form>
  );
}
