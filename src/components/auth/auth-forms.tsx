"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useLang } from "@/lib/use-lang";
import {
  magicLink, requestPasswordReset, resendConfirmation, signIn, signUp, updatePassword, type AuthState,
} from "@/lib/actions/auth";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/form";
import { Alert } from "../ui/card";
import { track } from "@/lib/analytics";

type Translate = ReturnType<typeof useTranslations>;

function Messages({ state, t }: { state: AuthState; t: Translate }) {
  if (!state) return null;
  const tr = t as unknown as (key: string, values?: Record<string, string>) => string;
  return (
    <>
      {state.error ? <Alert tone="danger">{tr(state.error, { email: state.email ?? "" })}</Alert> : null}
      {state.notice ? <Alert tone="success">{tr(state.notice, { email: state.email ?? "" })}</Alert> : null}
    </>
  );
}

function ResendBox({ email }: { email: string }) {
  const t = useTranslations();
  const locale = useLang();
  const [state, action, pending] = useActionState(resendConfirmation, null);
  return (
    <form action={action} className="space-y-2 rounded-lg border border-line bg-bg p-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="email" value={email} />
      <p className="text-sm text-muted">{t("auth.resend_hint")}</p>
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>{pending ? t("common.sending") : t("auth.resend")}</Button>
      <Messages state={state} t={t} />
    </form>
  );
}

function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const t = useTranslations("auth");
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} className="pe-20" />
      <button type="button" onClick={() => setShown((s) => !s)} className="absolute inset-y-0 end-0 px-3 text-sm font-semibold text-primary" aria-pressed={shown}>
        {shown ? t("hide_password") : t("show_password")}
      </button>
    </div>
  );
}

export function SignUpForm() {
  const t = useTranslations();
  const locale = useLang();
  const [state, action, pending] = useActionState(signUp, null);
  useEffect(() => track("signup_started"), []);
  useEffect(() => {
    if (state?.notice) track("signup_completed");
  }, [state]);

  if (state?.notice) {
    return (
      <div className="space-y-4">
        <Alert tone="success" title={t("auth.check_email_title")}>{t("auth.notices.check_email", { email: state.email ?? "" })}</Alert>
        <ul className="list-disc space-y-1 ps-5 text-sm text-muted">
          <li>{t("auth.check_email_tip_spam")}</li>
          <li>{t("auth.check_email_tip_browser")}</li>
        </ul>
        {state.email ? <ResendBox email={state.email} /> : null}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <Messages state={state} t={t} />
      {state?.error === "auth.errors.exists" ? (
        <p className="text-sm">
          <Link className="font-semibold text-primary underline" href={`/${locale}/login`}>{t("auth.go_to_login")}</Link>
          {" · "}
          <Link className="font-semibold text-primary underline" href={`/${locale}/forgot-password`}>{t("auth.forgot")}</Link>
        </p>
      ) : null}
      <Field id="email" label={t("auth.email")} required>
        {(a) => <Input {...a} name="email" type="email" autoComplete="email" inputMode="email" dir="ltr" defaultValue={state?.email} />}
      </Field>
      <Field id="password" label={t("auth.password")} hint={t("auth.password_hint")} required>
        {(a) => <PasswordInput {...a} name="password" autoComplete="new-password" minLength={8} dir="ltr" />}
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? t("common.sending") : t("auth.create_account")}</Button>
      <p className="text-xs text-muted">{t.rich("auth.agree", {
        terms: (c) => <Link className="underline" href={`/${locale}/terms`}>{c}</Link>,
        privacy: (c) => <Link className="underline" href={`/${locale}/privacy`}>{c}</Link>,
      })}</p>
    </form>
  );
}

export function SignInForm({ next }: { next?: string }) {
  const t = useTranslations();
  const locale = useLang();
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [state, action, pending] = useActionState(signIn, null);
  const [magicState, magicAction, magicPending] = useActionState(magicLink, null);

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label={t("auth.method")} className="grid grid-cols-2 gap-1 rounded-lg bg-bg p-1">
        {(["password", "magic"] as const).map((m) => (
          <button key={m} role="tab" type="button" aria-selected={mode === m} onClick={() => setMode(m)}
            className={`min-h-10 rounded-md text-sm font-semibold ${mode === m ? "bg-surface text-ink shadow-sm" : "text-muted"}`}>
            {t(m === "password" ? "auth.with_password" : "auth.with_link")}
          </button>
        ))}
      </div>

      {mode === "password" ? (
        <form action={action} className="space-y-4" noValidate>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="next" value={next ?? ""} />
          <Messages state={state} t={t} />
          <Field id="email" label={t("auth.email")} required>
            {(a) => <Input {...a} name="email" type="email" autoComplete="email" inputMode="email" dir="ltr" defaultValue={state?.email} />}
          </Field>
          <Field id="password" label={t("auth.password")} required>
            {(a) => <PasswordInput {...a} name="password" autoComplete="current-password" dir="ltr" />}
          </Field>
          <div className="flex items-center justify-between">
            <Link href={`/${locale}/forgot-password`} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("auth.forgot")}</Link>
          </div>
          <Button type="submit" className="w-full" disabled={pending}>{pending ? t("common.sending") : t("auth.sign_in")}</Button>
          {state?.canResend && state.email ? <ResendBox email={state.email} /> : null}
        </form>
      ) : (
        <form action={magicAction} className="space-y-4" noValidate>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="next" value={next ?? ""} />
          <p className="text-sm text-muted">{t("auth.magic_hint")}</p>
          <Messages state={magicState} t={t} />
          <Field id="magic-email" label={t("auth.email")} required>
            {(a) => <Input {...a} name="email" type="email" autoComplete="email" inputMode="email" dir="ltr" defaultValue={magicState?.email} />}
          </Field>
          <Button type="submit" className="w-full" disabled={magicPending}>{magicPending ? t("common.sending") : t("auth.send_link")}</Button>
        </form>
      )}
    </div>
  );
}

export function ForgotPasswordForm() {
  const t = useTranslations();
  const locale = useLang();
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <Messages state={state} t={t} />
      <Field id="email" label={t("auth.email")} required>
        {(a) => <Input {...a} name="email" type="email" autoComplete="email" dir="ltr" defaultValue={state?.email} />}
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? t("common.sending") : t("auth.send_reset")}</Button>
    </form>
  );
}

export function ResetPasswordForm() {
  const t = useTranslations();
  const locale = useLang();
  const [state, action, pending] = useActionState(updatePassword, null);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <Messages state={state} t={t} />
      <Field id="password" label={t("auth.new_password")} hint={t("auth.password_hint")} required>
        {(a) => <PasswordInput {...a} name="password" autoComplete="new-password" minLength={8} dir="ltr" />}
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? t("common.sending") : t("auth.save_password")}</Button>
    </form>
  );
}
