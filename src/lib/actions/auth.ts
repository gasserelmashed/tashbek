"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { serverClient } from "../supabase/server";
import { SITE_URL } from "../supabase/env";
import { allow } from "../rate-limit";
import { safeNext } from "../auth/redirects";
import { asLocale } from "../i18n";
import { passwordProblem } from "../auth/password";

// Auth actions return a message key (auth.errors.* / auth.notices.*) rather than raw Supabase text,
// so every failure has a clear, translated explanation and a next step.

export type AuthState = {
  error?: string;
  notice?: string;
  email?: string;
  canResend?: boolean;
} | null;

const emailSchema = z.string().trim().toLowerCase().email();

function mapError(code: string | undefined, message: string): string {
  const m = `${code ?? ""} ${message}`.toLowerCase();
  if (m.includes("rate_limit") || m.includes("rate limit") || m.includes("too many")) return "auth.errors.rate_limited";
  if (m.includes("email_not_confirmed") || m.includes("not confirmed")) return "auth.errors.not_confirmed";
  if (m.includes("invalid_credentials") || m.includes("invalid login")) return "auth.errors.invalid_credentials";
  if (m.includes("weak_password") || m.includes("password should")) return "auth.errors.weak_password";
  if (m.includes("user_already_exists") || m.includes("already registered")) return "auth.errors.exists";
  if (m.includes("signup_disabled")) return "auth.errors.signup_disabled";
  if (m.includes("email_address_invalid") || m.includes("invalid format")) return "auth.errors.invalid_email";
  return "auth.errors.generic";
}

const callback = (next: string) => `${SITE_URL}/auth/callback?next=${encodeURIComponent(next)}`;

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const locale = asLocale(form.get("locale"));
  const email = emailSchema.safeParse(form.get("email"));
  const password = String(form.get("password") ?? "");
  if (!email.success) return { error: "auth.errors.invalid_email" };
  const weak = passwordProblem(password);
  if (weak) return { error: weak, email: email.data };
  if (form.get("terms") !== "on") return { error: "auth.errors.terms_required", email: email.data };
  if (!(await allow("signup"))) return { error: "auth.errors.too_many_attempts", email: email.data };

  // Investors and talent sign up from their own pages and land on their own form instead of company onboarding.
  const intent = form.get("intent");
  const landing = intent === "investor" ? `/${locale}/investor/profile` : intent === "talent" ? `/${locale}/talent/profile` : `/${locale}/onboarding`;
  const supabase = await serverClient();
  const { data, error } = await supabase.auth.signUp({
    email: email.data,
    password,
    options: { emailRedirectTo: callback(landing), data: { locale } },
  });
  if (error) return { error: mapError(error.code, error.message), email: email.data, canResend: error.code === "over_email_send_rate_limit" ? false : undefined };
  // Supabase hides existing accounts: it returns a user with no identities and sends nothing.
  if (data.user && (data.user.identities?.length ?? 0) === 0) return { error: "auth.errors.exists", email: email.data };
  if (data.session) redirect(landing);
  return { notice: "auth.notices.check_email", email: email.data, canResend: true };
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const locale = asLocale(form.get("locale"));
  const email = emailSchema.safeParse(form.get("email"));
  const password = String(form.get("password") ?? "");
  if (!email.success) return { error: "auth.errors.invalid_email" };
  if (!password) return { error: "auth.errors.invalid_credentials", email: email.data };
  if (!(await allow("login"))) return { error: "auth.errors.too_many_attempts", email: email.data };

  const supabase = await serverClient();
  const { error } = await supabase.auth.signInWithPassword({ email: email.data, password });
  if (error) {
    const key = mapError(error.code, error.message);
    return { error: key, email: email.data, canResend: key === "auth.errors.not_confirmed" };
  }
  redirect(safeNext(String(form.get("next") ?? ""), `/${locale}/dashboard`));
}

export async function magicLink(_: AuthState, form: FormData): Promise<AuthState> {
  const locale = asLocale(form.get("locale"));
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { error: "auth.errors.invalid_email" };
  if (!(await allow("login"))) return { error: "auth.errors.too_many_attempts", email: email.data };
  const supabase = await serverClient();
  const next = safeNext(String(form.get("next") ?? ""), `/${locale}/dashboard`);
  const { error } = await supabase.auth.signInWithOtp({ email: email.data, options: { emailRedirectTo: callback(next), shouldCreateUser: true, data: { locale } } });
  if (error) return { error: mapError(error.code, error.message), email: email.data };
  return { notice: "auth.notices.magic_sent", email: email.data };
}

export async function resendConfirmation(_: AuthState, form: FormData): Promise<AuthState> {
  const locale = asLocale(form.get("locale"));
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { error: "auth.errors.invalid_email" };
  if (!(await allow("signup"))) return { error: "auth.errors.too_many_attempts", email: email.data };
  const supabase = await serverClient();
  const { error } = await supabase.auth.resend({ type: "signup", email: email.data, options: { emailRedirectTo: callback(`/${locale}/onboarding`) } });
  if (error) return { error: mapError(error.code, error.message), email: email.data };
  return { notice: "auth.notices.resent", email: email.data, canResend: true };
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const locale = asLocale(form.get("locale"));
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { error: "auth.errors.invalid_email" };
  if (!(await allow("login"))) return { error: "auth.errors.too_many_attempts", email: email.data };
  const supabase = await serverClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: callback(`/${locale}/reset-password`) });
  if (error) return { error: mapError(error.code, error.message), email: email.data };
  // Same answer whether or not the account exists.
  return { notice: "auth.notices.reset_sent", email: email.data };
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  const locale = asLocale(form.get("locale"));
  const password = String(form.get("password") ?? "");
  const weak = passwordProblem(password);
  if (weak) return { error: weak };
  if (password !== String(form.get("confirm") ?? "")) return { error: "auth.errors.passwords_mismatch" };
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "auth.errors.reset_session_missing" };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: mapError(error.code, error.message) };
  redirect(`/${locale}/dashboard?notice=password_updated`);
}

export async function signOut(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const supabase = await serverClient();
  await supabase.auth.signOut();
  redirect(`/${locale}`);
}
