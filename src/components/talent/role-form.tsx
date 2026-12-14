"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2 } from "lucide-react";
import { saveEquityRole, type RoleState } from "@/lib/actions/talent";
import { COMPENSATION_TYPES, TALENT_CATEGORIES, WORK_MODES, type EquityRole } from "@/lib/talent";
import { useLang } from "@/lib/use-lang";
import { Button } from "../ui/button";
import { Alert } from "../ui/card";
import { Field, Input, Select, Textarea } from "../ui/form";

/** A company's role offered for equity or a revenue share instead of a salary. */
export function RoleForm({ initial }: { initial: EquityRole | null }) {
  const t = useTranslations();
  const tr = t as unknown as (key: string, values?: Record<string, string | number>) => string;
  const locale = useLang();
  const [state, action, pending] = useActionState<RoleState, FormData>(saveEquityRole, null);
  const [comp, setComp] = useState<string>(initial?.compensation_type ?? "equity");

  if (state?.ok && !initial) {
    return (
      <div className="space-y-4 text-center" role="status">
        <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden="true" />
        <h2 className="text-xl font-bold">{t("talent.roles.done_title")}</h2>
        <p className="text-muted">{t("talent.roles.done_body")}</p>
        <div className="flex flex-wrap justify-center gap-4">
          {state.id ? <Link href={`/${locale}/roles/${state.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("talent.roles.view_public")}</Link> : null}
          <Link href={`/${locale}/talents`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("talent.roles.browse_people")}</Link>
          <Link href={`/${locale}/settings/company/roles`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("talent.roles.back")}</Link>
        </div>
      </div>
    );
  }

  const err = (k: string) => (state?.errors?.[k] ? tr(state.errors[k]) : null);
  const optional = t("common.optional");
  const v = (k: keyof EquityRole) => {
    const x = initial?.[k];
    if (x === null || x === undefined) return "";
    return Array.isArray(x) ? x.join("، ") : String(x);
  };
  const usesEquity = comp !== "revenue_share";
  return (
    <form action={action} className="space-y-6" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <input type="hidden" name="status" value={initial?.status ?? "open"} />
      {state?.ok ? <Alert tone="success">{t("talent.roles.saved")}</Alert> : null}
      {state?.message ? <Alert tone="danger">{tr(state.message)}</Alert> : null}
      {state?.errors ? <Alert tone="danger">{t("talent.form.fix_errors")}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="title" label={t("talent.role_fields.title")} hint={t("talent.role_hints.title")} required error={err("title")}>
          {(a) => <Input {...a} name="title" defaultValue={v("title")} maxLength={120} />}
        </Field>
        <Field id="category" label={t("talent.role_fields.category")} required error={err("category")}>
          {(a) => (
            <Select {...a} name="category" defaultValue={v("category")}>
              <option value="" disabled>{t("common.choose")}</option>
              {TALENT_CATEGORIES.map((k) => <option key={k} value={k}>{t(`talent.categories.${k}`)}</option>)}
            </Select>
          )}
        </Field>
      </div>
      <Field id="description" label={t("talent.role_fields.description")} hint={t("talent.role_hints.description")} required error={err("description")}>
        {(a) => <Textarea {...a} name="description" defaultValue={v("description")} maxLength={3000} rows={6} />}
      </Field>
      <Field id="skills" label={t("talent.role_fields.skills")} hint={t("talent.hints.skills")} optionalLabel={optional} error={err("skills")}>
        {(a) => <Input {...a} name="skills" defaultValue={v("skills")} maxLength={600} />}
      </Field>

      <fieldset className="space-y-4 rounded-lg border border-line p-4">
        <legend className="px-1 font-bold">{t("talent.role_fields.share_section")}</legend>
        <Field id="compensation_type" label={t("talent.role_fields.compensation_type")} required error={err("compensation_type")}>
          {(a) => (
            <Select {...a} name="compensation_type" value={comp} onChange={(e) => setComp(e.target.value)}>
              {COMPENSATION_TYPES.map((c) => <option key={c} value={c}>{t(`talent.compensation.${c}`)}</option>)}
            </Select>
          )}
        </Field>
        {usesEquity ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="equity_min" label={t("talent.role_fields.equity_min")} optionalLabel={optional} error={err("equity_min")}>
              {(a) => <Input {...a} name="equity_min" defaultValue={v("equity_min")} inputMode="decimal" dir="ltr" placeholder="%" />}
            </Field>
            <Field id="equity_max" label={t("talent.role_fields.equity_max")} hint={t("talent.role_hints.equity")} error={err("equity_max")}>
              {(a) => <Input {...a} name="equity_max" defaultValue={v("equity_max")} inputMode="decimal" dir="ltr" placeholder="%" />}
            </Field>
          </div>
        ) : (
          <Field id="revenue_share_pct" label={t("talent.role_fields.revenue_share_pct")} hint={t("talent.role_hints.revenue_share")} required error={err("revenue_share_pct")} className="max-w-xs">
            {(a) => <Input {...a} name="revenue_share_pct" defaultValue={v("revenue_share_pct")} inputMode="decimal" dir="ltr" placeholder="%" />}
          </Field>
        )}
        <Field id="vesting_note" label={t("talent.role_fields.vesting_note")} hint={t("talent.role_hints.vesting_note")} optionalLabel={optional} error={err("vesting_note")}>
          {(a) => <Textarea {...a} name="vesting_note" defaultValue={v("vesting_note")} maxLength={300} rows={2} />}
        </Field>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="hours_per_week" label={t("talent.role_fields.hours_per_week")} optionalLabel={optional} error={err("hours_per_week")}>
          {(a) => <Input {...a} name="hours_per_week" defaultValue={v("hours_per_week")} inputMode="numeric" dir="ltr" />}
        </Field>
        <Field id="work_mode" label={t("talent.role_fields.work_mode")} required error={err("work_mode")}>
          {(a) => (
            <Select {...a} name="work_mode" defaultValue={v("work_mode") || "remote"}>
              {WORK_MODES.map((m) => <option key={m} value={m}>{t(`talent.work_modes.${m}`)}</option>)}
            </Select>
          )}
        </Field>
        <Field id="city" label={t("talent.role_fields.city")} optionalLabel={optional} error={err("city")}>
          {(a) => <Input {...a} name="city" defaultValue={v("city")} maxLength={80} />}
        </Field>
      </div>

      <p className="text-sm text-muted">{t("talent.roles.legal_note")}</p>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {pending ? t("common.saving") : initial ? t("common.save_changes") : t("talent.roles.submit")}
      </Button>
    </form>
  );
}
