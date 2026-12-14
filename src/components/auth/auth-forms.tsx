"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Circle, Eye, EyeOff, KeyRound, Loader2, MailCheck } from "lucide-react";
import { useLang } from "@/lib/use-lang";
import {
  magicLink, requestPasswordReset, resendConfirmation, signIn, signUp, updatePassword, type AuthState,
} from "@/lib/actions/auth";
import { joinWithNewAccount } from "@/lib/actions/onboarding";
import { PASSWORD_RULES, passwordProblem, passwordStrength } from "@/lib/auth/password";
import { cn } from "@/lib/cn";
import { Button, buttonVariants } from "../ui/button";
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

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  const t = useTranslations("common");
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
      {pending ? <><Loader2 className="size-4 animate-spin" aria-hidden="true" />{t("sending")}</> : children}
    </Button>
  );
}

/** Counts down from `seconds`; `restart` starts it again. Used to space out resend requests. */
function useCooldown(seconds: number, initial = seconds) {
  const [left, setLeft] = useState(initial);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return [left, () => setLeft(seconds)] as const;
}

/**
 * A password typed for the current submission. React resets the form after a server action runs,
 * so the typed value only counts while `state` is the one it was typed under.
 */
function usePasswordFor(state: AuthState) {
  const [typed, setTyped] = useState<{ value: string; state: AuthState }>({ value: "", state });
  return [typed.state === state ? typed.value : "", (value: string) => setTyped({ value, state })] as const;
}

/** Checks the rules in the browser first, so a mistake never costs the founder what they typed. */
function guard(check: (f: FormData) => string | null, setError: (e: string | null) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    const problem = check(new FormData(e.currentTarget));
    setError(problem);
    if (problem) e.preventDefault();
  };
}

function PasswordInput({ onValue, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { onValue?: (v: string) => void }) {
  const t = useTranslations("auth");
  const t2 = useTranslations("auth2");
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.("CapsLock") ?? false);
  return (
    <div>
      {/* The wrapper takes the field's direction so the eye button sits at the end of the typed text. */}
      <div className="relative" dir={props.dir}>
        <Input {...props} type={shown ? "text" : "password"} className="pe-12" onKeyDown={checkCaps} onKeyUp={checkCaps}
          onChange={(e) => onValue?.(e.target.value)} />
        <button type="button" onClick={() => setShown((s) => !s)} aria-pressed={shown} aria-label={shown ? t("hide_password") : t("show_password")}
          className="absolute inset-y-0 end-0 grid w-12 place-items-center rounded-e-lg text-muted hover:text-ink">
          {shown ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
        </button>
      </div>
      <p aria-live="polite" className="mt-1 text-sm font-semibold text-warning">{caps ? t2("caps_lock") : ""}</p>
    </div>
  );
}

const STRENGTH_COLORS = ["bg-danger", "bg-warning", "bg-primary", "bg-success"];

function PasswordChecklist({ value }: { value: string }) {
  const t = useTranslations("auth2");
  const level = passwordStrength(value);
  return (
    <div className="space-y-2" id="password-rules">
      <div className="flex gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors", value && i <= level ? STRENGTH_COLORS[level] : "bg-line")} />
        ))}
      </div>
      <p className="text-xs text-muted" aria-live="polite">{value ? t("strength_label", { level: t(`strength_${level}`) }) : " "}</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(value);
          return (
            <li key={r.key} className={cn("flex items-center gap-1.5", ok ? "text-success" : "text-muted")}>
              {ok ? <Check className="size-4" aria-hidden="true" /> : <Circle className="size-3.5" aria-hidden="true" />}
              {t(r.key)}
              <span className="sr-only">{ok ? " ✓" : ""}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const INBOXES: { match: RegExp; key: "open_gmail" | "open_outlook" | "open_yahoo"; url: string }[] = [
  { match: /@(gmail|googlemail)\.com$/i, key: "open_gmail", url: "https://mail.google.com/mail/u/0/#inbox" },
  { match: /@(outlook|hotmail|live|msn)\.[a-z.]+$/i, key: "open_outlook", url: "https://outlook.live.com/mail/0/inbox" },
  { match: /@(yahoo|ymail)\.[a-z.]+$/i, key: "open_yahoo", url: "https://mail.yahoo.com" },
];

/** The "we sent you an email" screen: what to do next, a shortcut to the inbox, and a paced resend. */
function SentScreen({ title, body, email, children }: { title: string; body: string; email: string; children?: React.ReactNode }) {
  const t = useTranslations("auth2");
  const inbox = INBOXES.find((i) => i.match.test(email));
  return (
    <div className="space-y-5 text-center" role="status">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-primary-soft text-primary" aria-hidden="true"><MailCheck className="size-8" /></span>
      <div className="space-y-2">
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="text-sm text-muted">{t("sent_to")} <strong className="ltr-nums text-ink">{email}</strong></p>
        <p className="text-muted">{body}</p>
      </div>
      {inbox ? <a href={inbox.url} target="_blank" rel="noreferrer" className={buttonVariants({ size: "lg", className: "w-full" })}>{t(inbox.key)}</a> : null}
      <div className="text-start">{children}</div>
    </div>
  );
}

function ResendButton({ action, pending, email, label, extra, justSent = true }: {
  action: (form: FormData) => void; pending: boolean; email: string; label: string; extra?: React.ReactNode; justSent?: boolean;
}) {
  const t = useTranslations("auth2");
  const locale = useLang();
  const [left, restart] = useCooldown(60, justSent ? 60 : 0);
  return (
    <form action={(f) => { restart(); action(f); }} className="space-y-2 rounded-xl border border-line bg-bg p-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="email" value={email} />
      {extra}
      <Button type="submit" variant="secondary" className="w-full" disabled={pending || left > 0}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {left > 0 ? t("resend_in", { seconds: left }) : label}
      </Button>
    </form>
  );
}

function ConfirmResend({ email, justSent = true }: { email: string; justSent?: boolean }) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(resendConfirmation, null);
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">{t("auth.resend_hint")}</p>
      <ResendButton action={action} pending={pending} email={email} label={t("auth.resend")} justSent={justSent} />
      <Messages state={state} t={t} />
    </div>
  );
}

export function SignUpForm({ intent }: { intent?: "investor" | "talent" } = {}) {
  // A new key throws away the finished state when the founder wants to use another email.
  const [round, setRound] = useState(0);
  return <SignUpInner key={round} intent={intent} onRestart={() => setRound((r) => r + 1)} />;
}

function SignUpInner({ onRestart, intent }: { onRestart: () => void; intent?: "investor" | "talent" }) {
  const t = useTranslations();
  const locale = useLang();
  const [state, action, pending] = useActionState(signUp, null);
  const [password, setPassword] = usePasswordFor(state);
  const [localError, setLocalError] = useState<string | null>(null);
  useEffect(() => track("signup_started"), []);
  useEffect(() => {
    if (state?.notice) track("signup_completed");
  }, [state]);

  if (state?.notice && state.email) {
    return (
      <SentScreen title={t("auth.check_email_title")} body={t("auth2.check_email_body")} email={state.email}>
        <ul className="mb-4 list-disc space-y-1 ps-5 text-sm text-muted">
          <li>{t("auth.check_email_tip_spam")}</li>
          <li>{t("auth.check_email_tip_browser")}</li>
        </ul>
        <ConfirmResend email={state.email} />
        <button type="button" onClick={onRestart} className="mt-4 text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("auth2.wrong_email")}</button>
      </SentScreen>
    );
  }

  return (
    <form action={action} className="space-y-5" noValidate
      onSubmit={guard((f) => passwordProblem(String(f.get("password") ?? "")) ?? (f.get("terms") === "on" ? null : "auth.errors.terms_required"), setLocalError)}>
      <input type="hidden" name="locale" value={locale} />
      {intent ? <input type="hidden" name="intent" value={intent} /> : null}
      <Messages state={localError ? { error: localError } : state} t={t} />
      {state?.error === "auth.errors.exists" ? (
        <p className="text-sm">
          <Link className="font-semibold text-primary underline" href={`/${locale}/login`}>{t("auth.go_to_login")}</Link>
          {" · "}
          <Link className="font-semibold text-primary underline" href={`/${locale}/forgot-password`}>{t("auth.forgot")}</Link>
        </p>
      ) : null}
      <Field id="email" label={t("auth.email")} required>
        {(a) => <Input {...a} name="email" type="email" autoComplete="email" inputMode="email" dir="ltr" placeholder="name@company.com" defaultValue={state?.email} />}
      </Field>
      <Field id="password" label={t("auth.password")} required>
        {(a) => <PasswordInput {...a} aria-describedby="password-rules" name="password" autoComplete="new-password" minLength={8} dir="ltr" onValue={setPassword} />}
      </Field>
      <PasswordChecklist value={password} />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="terms" required className="mt-0.5 size-5 shrink-0 accent-primary" />
        <span>{t.rich("auth2.terms_label", {
          terms: (c) => <Link className="font-semibold text-primary underline" href={`/${locale}/terms`} target="_blank">{c}</Link>,
          privacy: (c) => <Link className="font-semibold text-primary underline" href={`/${locale}/privacy`} target="_blank">{c}</Link>,
        })}</span>
      </label>
      <Submit pending={pending}>{t("auth.create_account")}</Submit>
    </form>
  );
}

export function SignInForm({ next }: { next?: string }) {
  const t = useTranslations();
  const locale = useLang();
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [state, action, pending] = useActionState(signIn, null);
  const [magicState, magicAction, magicPending] = useActionState(magicLink, null);

  if (mode === "magic" && magicState?.notice && magicState.email) {
    return (
      <SentScreen title={t("auth2.magic_title")} body={t("auth2.magic_body")} email={magicState.email}>
        <ResendButton action={magicAction} pending={magicPending} email={magicState.email} label={t("auth.send_link")}
          extra={<input type="hidden" name="next" value={next ?? ""} />} />
        <button type="button" onClick={() => setMode("password")} className="mt-4 text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("auth.with_password")}</button>
      </SentScreen>
    );
  }

  return (
    <div className="space-y-5">
      <div role="tablist" aria-label={t("auth.method")} className="grid grid-cols-2 gap-1 rounded-xl bg-bg p-1">
        {(["password", "magic"] as const).map((m) => (
          <button key={m} role="tab" type="button" aria-selected={mode === m} onClick={() => setMode(m)}
            className={cn("min-h-10 rounded-lg text-sm font-semibold transition-colors", mode === m ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}>
            {t(m === "password" ? "auth.with_password" : "auth.with_link")}
          </button>
        ))}
      </div>

      {mode === "password" ? (
        <form action={action} className="space-y-5" noValidate>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="next" value={next ?? ""} />
          <Messages state={state} t={t} />
          <Field id="email" label={t("auth.email")} required>
            {(a) => <Input {...a} name="email" type="email" autoComplete="email" inputMode="email" dir="ltr" placeholder="name@company.com" defaultValue={state?.email} />}
          </Field>
          <div className="space-y-1">
            <Field id="password" label={t("auth.password")} required>
              {(a) => <PasswordInput {...a} name="password" autoComplete="current-password" dir="ltr" />}
            </Field>
            <div className="flex justify-end">
              <Link href={`/${locale}/forgot-password`} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("auth.forgot")}</Link>
            </div>
          </div>
          <Submit pending={pending}>{t("auth.sign_in")}</Submit>
          {state?.canResend && state.email ? <ConfirmResend email={state.email} justSent={false} /> : null}
        </form>
      ) : (
        <form action={magicAction} className="space-y-5" noValidate>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="next" value={next ?? ""} />
          <p className="text-sm text-muted">{t("auth.magic_hint")}</p>
          <Messages state={magicState} t={t} />
          <Field id="magic-email" label={t("auth.email")} required>
            {(a) => <Input {...a} name="email" type="email" autoComplete="email" inputMode="email" dir="ltr" placeholder="name@company.com" defaultValue={magicState?.email} />}
          </Field>
          <Submit pending={magicPending}>{t("auth.send_link")}</Submit>
        </form>
      )}
    </div>
  );
}

export function ForgotPasswordForm() {
  const t = useTranslations();
  const locale = useLang();
  const [state, action, pending] = useActionState(requestPasswordReset, null);

  if (state?.notice && state.email) {
    return (
      <SentScreen title={t("auth2.reset_sent_title")} body={t("auth2.reset_sent_body")} email={state.email}>
        <ResendButton action={action} pending={pending} email={state.email} label={t("auth.send_reset")} />
        <Link href={`/${locale}/login`} className="mt-4 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("auth2.back_to_login")}</Link>
      </SentScreen>
    );
  }

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <Messages state={state} t={t} />
      <Field id="email" label={t("auth.email")} required>
        {(a) => <Input {...a} name="email" type="email" autoComplete="email" inputMode="email" dir="ltr" placeholder="name@company.com" defaultValue={state?.email} />}
      </Field>
      <Submit pending={pending}>{t("auth.send_reset")}</Submit>
      <p className="text-center text-sm"><Link href={`/${locale}/login`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("auth2.back_to_login")}</Link></p>
    </form>
  );
}

export function ResetPasswordForm() {
  const t = useTranslations();
  const locale = useLang();
  const [state, action, pending] = useActionState(updatePassword, null);
  const [password, setPassword] = usePasswordFor(state);
  const [localError, setLocalError] = useState<string | null>(null);
  const check = (f: FormData) => {
    const pw = String(f.get("password") ?? "");
    return passwordProblem(pw) ?? (pw === String(f.get("confirm") ?? "") ? null : "auth.errors.passwords_mismatch");
  };
  return (
    <form action={action} className="space-y-5" noValidate onSubmit={guard(check, setLocalError)}>
      <input type="hidden" name="locale" value={locale} />
      <Messages state={localError ? { error: localError } : state} t={t} />
      {state?.error === "auth.errors.reset_session_missing" ? (
        <Link href={`/${locale}/forgot-password`} className={buttonVariants({ variant: "secondary", className: "w-full" })}>{t("auth2.request_new_link")}</Link>
      ) : null}
      <Field id="password" label={t("auth.new_password")} required>
        {(a) => <PasswordInput {...a} aria-describedby="password-rules" name="password" autoComplete="new-password" minLength={8} dir="ltr" onValue={setPassword} />}
      </Field>
      <PasswordChecklist value={password} />
      <Field id="confirm" label={t("auth2.confirm_password")} required>
        {(a) => <PasswordInput {...a} name="confirm" autoComplete="new-password" dir="ltr" />}
      </Field>
      <Submit pending={pending}>{t("auth.save_password")}</Submit>
    </form>
  );
}

/** Shown on /reset-password when the visitor has no recovery session (link used, expired or opened elsewhere). */
export function ResetLinkExpired() {
  const t = useTranslations("auth2");
  const locale = useLang();
  return (
    <div className="space-y-5 text-center" role="alert">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-warning-soft text-warning" aria-hidden="true"><KeyRound className="size-8" /></span>
      <div className="space-y-2">
        <h2 className="text-xl font-bold">{t("reset_expired_title")}</h2>
        <p className="text-muted">{t("reset_expired_body")}</p>
      </div>
      <Link href={`/${locale}/forgot-password`} className={buttonVariants({ size: "lg", className: "w-full" })}>{t("request_new_link")}</Link>
    </div>
  );
}

/** Invited to an accelerator with no account yet: the email is fixed, they only choose a password. */
export function InviteSignupForm({ token, email }: { token: string; email: string }) {
  const t = useTranslations();
  const locale = useLang();
  const [state, action, pending] = useActionState(joinWithNewAccount, null);
  const [password, setPassword] = usePasswordFor(state);
  const [localError, setLocalError] = useState<string | null>(null);
  return (
    <form action={action} className="space-y-5" noValidate
      onSubmit={guard((f) => passwordProblem(String(f.get("password") ?? "")) ?? (f.get("terms") === "on" ? null : "auth.errors.terms_required"), setLocalError)}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="token" value={token} />
      <Messages state={localError ? { error: localError } : state} t={t} />
      <Field id="invite-email" label={t("auth.email")}>
        {(a) => <Input {...a} value={email} readOnly dir="ltr" className="bg-bg" />}
      </Field>
      <Field id="password" label={t("invite.choose_password")} required>
        {(a) => <PasswordInput {...a} aria-describedby="password-rules" name="password" autoComplete="new-password" minLength={8} dir="ltr" onValue={setPassword} />}
      </Field>
      <PasswordChecklist value={password} />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="terms" required className="mt-0.5 size-5 shrink-0 accent-primary" />
        <span>{t.rich("auth2.terms_label", {
          terms: (c) => <Link className="font-semibold text-primary underline" href={`/${locale}/terms`} target="_blank">{c}</Link>,
          privacy: (c) => <Link className="font-semibold text-primary underline" href={`/${locale}/privacy`} target="_blank">{c}</Link>,
        })}</span>
      </label>
      <Submit pending={pending}>{t("invite.create_and_join")}</Submit>
    </form>
  );
}
