"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { useLang } from "@/lib/use-lang";
import { deleteAccount } from "@/lib/actions/founder";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/form";
import { Alert } from "../ui/card";

export function DeleteAccountForm() {
  const t = useTranslations();
  const locale = useLang();
  const [state, action, pending] = useActionState(deleteAccount, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="locale" value={locale} />
      {state?.error ? <Alert tone="danger">{t(state.error as never)}</Alert> : null}
      <Field id="confirm" label={t("settings.account.delete_confirm_label")} hint={t("settings.account.delete_confirm_hint")} required>
        {(a) => <Input {...a} name="confirm" autoComplete="off" />}
      </Field>
      <Button type="submit" variant="danger" disabled={pending}>{t("settings.account.delete_button")}</Button>
    </form>
  );
}
