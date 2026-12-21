"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { saveIntroSettings, type IntroSettingsState } from "@/lib/actions/intros";
import { DEFAULT_LOOKING_FOR, LOOKING_FOR, type IntroKind, type IntroSettings, type LookingFor } from "@/lib/intros";
import { Alert } from "../ui/card";
import { Button } from "../ui/button";
import { Checkbox, ChoiceGroup, Field, Input, Select } from "../ui/form";
import type { IdentityOption } from "@/lib/intro-identities";


/** Turn Weekly Tashbek on, or change who you want to meet. */
export function IntroSettingsForm({ identities, current, firstTime }: {
  identities: IdentityOption[]; current: IntroSettings | null; firstTime: boolean;
}) {
  const t = useTranslations("intros");
  const router = useRouter();
  const usable = identities.filter((i) => !i.disabledReason);
  const currentValue = current
    ? `${current.identity_kind}:${current.company_id ?? current.organization_id ?? ""}`
    : usable[0]?.value ?? "";
  const [identity, setIdentity] = useState(currentValue);
  const kind = (identity.split(":")[0] || usable[0]?.kind || "company") as IntroKind;
  const [lookingFor, setLookingFor] = useState<string[]>(current?.looking_for ?? DEFAULT_LOOKING_FOR[kind]);
  const [state, action, pending] = useActionState<IntroSettingsState, FormData>(saveIntroSettings, null);

  useEffect(() => {
    if (state && "ok" in state) router.refresh();
  }, [state, router]);

  return (
    <form action={action} className="space-y-5">
      {state && "error" in state ? <Alert tone="danger">{t(state.error.replace(/^intros\./, "") as never)}</Alert> : null}
      {state && "ok" in state && !firstTime ? <Alert tone="success">{t("saved")}</Alert> : null}

      {identities.length > 1 || identities.some((i) => i.disabledReason) ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">{t("as_label")}</legend>
          <div className="space-y-1.5">
            {identities.map((i) => (
              <label key={i.value} className={`flex min-h-11 items-start gap-3 rounded-lg border px-3 py-2.5 text-sm ${identity === i.value ? "border-ink" : "border-line"} ${i.disabledReason ? "opacity-50" : "cursor-pointer"}`}>
                <input type="radio" name="identity" value={i.value} checked={identity === i.value} disabled={Boolean(i.disabledReason)}
                  onChange={() => { setIdentity(i.value); if (!current) setLookingFor(DEFAULT_LOOKING_FOR[i.kind]); }}
                  className="mt-0.5 size-4 accent-[var(--color-ink)]" />
                <span>
                  <span className="block font-semibold">{i.label}</span>
                  <span className="block text-xs text-muted">{i.disabledReason ?? t(`as.${i.kind}`)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : <input type="hidden" name="identity" value={identity} />}

      <ChoiceGroup name="looking_for" legend={t("looking_for_label")} hint={t("looking_for_hint")}
        options={LOOKING_FOR.map((v) => ({ value: v, label: t(`looking_for.${v}`) }))}
        value={lookingFor} onChange={(next) => setLookingFor(next as LookingFor[])} required />

      <Field id="weekly_ask" label={t("ask_label")} hint={t("ask_hint")} optionalLabel={t("optional")}>
        {(a) => <Input {...a} name="weekly_ask" maxLength={160} defaultValue={current?.weekly_ask ?? ""} placeholder={t(`ask_placeholder.${kind}`)} />}
      </Field>

      <Field id="per_week" label={t("per_week_label")} required>
        {(a) => (
          <Select {...a} name="per_week" defaultValue={String(current?.per_week ?? 2)}>
            {[1, 2, 3].map((n) => <option key={n} value={n}>{t("per_week_option", { count: n })}</option>)}
          </Select>
        )}
      </Field>

      <Checkbox id="email_me" label={t("email_me")} hint={t("email_me_hint")} defaultChecked={current?.email_me ?? true} />

      <p className="text-xs text-muted">{t("shared_note")}</p>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="enabled" value="on" disabled={pending || !identity || !lookingFor.length} className="flex-1">
          {pending ? t("saving") : current?.enabled ? t("save") : t("turn_on")}
        </Button>
        {current?.enabled ? (
          <Button type="submit" name="enabled" value="off" variant="secondary" disabled={pending}>{t("pause")}</Button>
        ) : null}
      </div>
    </form>
  );
}
