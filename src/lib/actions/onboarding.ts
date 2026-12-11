"use server";

import { createElement } from "react";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { serverClient } from "../supabase/server";
import { adminClient } from "../supabase/admin";
import { SITE_URL } from "../supabase/env";
import { allow } from "../rate-limit";
import { asLocale, countryName, getT, type Locale } from "../i18n";
import { passwordProblem } from "../auth/password";
import { orgApplicationSchema } from "../validation/organization";
import { flattenErrors, type FieldErrors } from "../validation/company";
import { sendTransactional } from "../email/send";
import { NewOrgApplicationEmail, OrgApplicationReceivedEmail, OrgApplicationRejectedEmail } from "../email/org-emails";
import { looksLikeToken, newInviteToken, sendInviteEmail } from "../org-invites";
import type { InvitePreview, OrgApplication, OrgMemberRole } from "../types";

// Accelerator onboarding: the public join form, the platform team's decision, team invitations,
// and joining through an invitation link. The database functions in migration 0014 are the real
// guard; these actions validate, send the emails and choose where to land.

async function uid() {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, uid: (data?.claims?.sub as string | undefined) ?? null, email: (data?.claims?.email as string | undefined) ?? null };
}

// ---------------------------------------------------------------- public join form

export type JoinState = { errors?: FieldErrors; message?: string; ok?: boolean; email?: string } | null;

export async function submitOrgApplication(_: JoinState, form: FormData): Promise<JoinState> {
  const locale = asLocale(form.get("locale"));
  // Bots fill every field; people never see this one.
  if (String(form.get("fax") ?? "")) return { ok: true };
  const values = Object.fromEntries(
    ["org_name", "kind", "website", "country", "city", "description", "programs", "contact_name", "contact_role", "contact_email", "contact_phone", "consent"]
      .map((k) => [k, form.get(k) === null ? undefined : String(form.get(k))]),
  );
  const parsed = orgApplicationSchema.safeParse(values);
  if (!parsed.success) return { errors: flattenErrors(parsed.error) };
  if (!(await allow("signup", undefined))) return { message: "join.errors.too_many" };

  const { uid: applicant } = await uid();
  const { consent: _consent, ...row } = parsed.data;
  void _consent;
  const db = adminClient();
  const { error } = await db.from("organization_applications").insert({ ...row, locale, applicant_id: applicant });
  if (error) return { message: error.code === "23505" ? "join.errors.already_pending" : "join.errors.failed" };

  after(async () => {
    const t = getT(locale);
    await sendTransactional({
      to: row.contact_email, template: "org_application_received", userId: applicant,
      subject: t("email.org_received.subject", { org: row.org_name }),
      email: createElement(OrgApplicationReceivedEmail, { locale, name: row.contact_name, orgName: row.org_name }),
    });
    const { data: ops } = await db.from("profiles").select("id,email,locale").eq("role", "operator").eq("is_seed", false);
    for (const op of (ops ?? []) as { id: string; email: string | null; locale: string }[]) {
      if (!op.email) continue;
      const opLocale = asLocale(op.locale);
      const ot = getT(opLocale);
      await sendTransactional({
        to: op.email, template: "org_application_new", userId: op.id,
        subject: ot("email.org_new_application.subject", { org: row.org_name }),
        email: createElement(NewOrgApplicationEmail, {
          locale: opLocale, orgName: row.org_name, kind: ot(`enums.org_kind.${row.kind}`), contact: `${row.contact_name} <${row.contact_email}>`,
          country: countryName(opLocale, row.country), description: row.description, url: `${SITE_URL}/${opLocale}/admin/organizations`,
        }),
      });
    }
  });
  return { ok: true, email: row.contact_email };
}

// ---------------------------------------------------------------- platform team decisions

const adminBack = (locale: string, notice: string) => redirect(`/${asLocale(locale)}/admin/organizations?notice=${notice}`);

export async function approveOrgApplication(form: FormData) {
  const locale = String(form.get("locale"));
  const id = String(form.get("application_id"));
  const { supabase } = await uid();
  const { token, hash } = newInviteToken();
  const { data, error } = await supabase.rpc("approve_organization_application", {
    p_application: id, p_token_hash: hash, p_can_publish: form.get("can_publish") === "on",
  });
  if (error || !data?.length) adminBack(locale, "decision_failed");
  const { data: app } = await supabase.from("organization_applications").select("*").eq("id", id).single();
  const a = app as OrgApplication;
  const sent = await sendInviteEmail({
    locale: asLocale(a.locale), to: a.contact_email, token, orgName: a.org_name, inviter: null, role: "admin", approved: true,
  });
  revalidatePath(`/${asLocale(locale)}/admin/organizations`);
  adminBack(locale, sent.status === "sent" ? "approved_sent" : "approved_email_failed");
}

export async function rejectOrgApplication(form: FormData) {
  const locale = String(form.get("locale"));
  const id = String(form.get("application_id"));
  const note = String(form.get("decision_note") ?? "").trim().slice(0, 2000) || null;
  const { supabase } = await uid();
  const { error } = await supabase.rpc("reject_organization_application", { p_application: id, p_note: note });
  if (error) adminBack(locale, "decision_failed");
  let notice = "rejected";
  if (form.get("notify") === "on") {
    const { data: app } = await supabase.from("organization_applications").select("*").eq("id", id).single();
    const a = app as OrgApplication;
    const l = asLocale(a.locale);
    const sent = await sendTransactional({
      to: a.contact_email, template: "org_application_rejected",
      subject: getT(l)("email.org_rejected.subject", { org: a.org_name }),
      email: createElement(OrgApplicationRejectedEmail, { locale: l, name: a.contact_name, orgName: a.org_name, note }),
    });
    notice = sent.status === "sent" ? "rejected_sent" : "rejected_email_failed";
  }
  adminBack(locale, notice);
}

// ---------------------------------------------------------------- invitations (org admins and the platform team)

const emailOk = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) && v.length <= 254;

async function invite(args: { orgId: string; email: string; role: OrgMemberRole; locale: Locale }) {
  const { supabase, uid: myId, email: me } = await uid();
  const { data: org } = await supabase.from("organizations").select("name").eq("id", args.orgId).maybeSingle();
  if (!org) return "forbidden";
  const { token, hash } = newInviteToken();
  const { error } = await supabase.rpc("create_org_invite", { p_org: args.orgId, p_email: args.email, p_role: args.role, p_token_hash: hash });
  if (error) return error.message.includes("already a member") ? "member_exists" : error.message.includes("forbidden") ? "forbidden" : "invite_failed";
  const { data: viewer } = await supabase.from("profiles").select("role").eq("id", myId ?? "").maybeSingle();
  // An operator inviting on the accelerator's behalf is "the Tashbek team", not their personal email.
  const inviter = viewer?.role === "operator" ? null : me;
  const sent = await sendInviteEmail({ locale: args.locale, to: args.email, token, orgName: org.name as string, inviter, role: args.role });
  return sent.status === "sent" ? "invite_sent" : "invite_email_failed";
}

const teamBack = (locale: string, orgId: string, notice: string) =>
  redirect(`/${asLocale(locale)}/org/team?org=${encodeURIComponent(orgId)}&notice=${notice}`);

/** Org admin invites a teammate by email. */
export async function inviteTeammate(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const orgId = String(form.get("organization_id"));
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role: OrgMemberRole = form.get("role") === "admin" ? "admin" : "member";
  if (!emailOk(email)) teamBack(locale, orgId, "invalid_email");
  if (!(await allow("form"))) teamBack(locale, orgId, "too_many");
  teamBack(locale, orgId, await invite({ orgId, email, role, locale }));
}

export async function resendInvite(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const orgId = String(form.get("organization_id"));
  const { supabase } = await uid();
  const { data } = await supabase.from("organization_invites").select("email,role").eq("id", String(form.get("invite_id"))).maybeSingle();
  if (!data) teamBack(locale, orgId, "invite_failed");
  if (!(await allow("form"))) teamBack(locale, orgId, "too_many");
  teamBack(locale, orgId, await invite({ orgId, email: data!.email as string, role: data!.role as OrgMemberRole, locale }));
}

export async function revokeInvite(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const orgId = String(form.get("organization_id"));
  const { supabase } = await uid();
  const { error } = await supabase.rpc("revoke_org_invite", { p_invite: String(form.get("invite_id")) });
  if (form.get("from") === "admin") adminBack(locale, error ? "invite_failed" : "invite_revoked");
  teamBack(locale, orgId, error ? "invite_failed" : "invite_revoked");
}

export async function removeTeamMember(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const orgId = String(form.get("organization_id"));
  const { supabase, uid: me } = await uid();
  const userId = String(form.get("user_id"));
  const { error } = await supabase.rpc("remove_org_member", { p_org: orgId, p_user: userId });
  if (!error && userId === me) redirect(`/${locale}/dashboard`);
  teamBack(locale, orgId, error ? (error.message.includes("last admin") ? "last_admin" : "remove_failed") : "member_removed");
}

export async function setTeamRole(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const orgId = String(form.get("organization_id"));
  const { supabase } = await uid();
  const role: OrgMemberRole = form.get("role") === "admin" ? "admin" : "member";
  const { error } = await supabase.rpc("set_org_member_role", { p_org: orgId, p_user: String(form.get("user_id")), p_role: role });
  teamBack(locale, orgId, error ? (error.message.includes("last admin") ? "last_admin" : "role_failed") : "role_updated");
}

/** Operator: invite someone to any accelerator from the admin page. */
export async function adminInviteToOrg(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!emailOk(email)) adminBack(locale, "invalid_email");
  const role: OrgMemberRole = form.get("role") === "member" ? "member" : "admin";
  adminBack(locale, await invite({ orgId: String(form.get("organization_id")), email, role, locale }));
}

// ---------------------------------------------------------------- joining through a link

export async function invitePreview(token: string): Promise<InvitePreview | null> {
  if (!looksLikeToken(token)) return null;
  const supabase = await serverClient();
  const { data } = await supabase.rpc("org_invite_preview", { p_token: token });
  return ((data ?? []) as InvitePreview[])[0] ?? null;
}

const inviteBack = (locale: Locale, token: string, error: string) => redirect(`/${locale}/invite/${token}?error=${error}`);

function joinError(message = "") {
  if (message.includes("another email")) return "wrong_account";
  if (message.includes("expired")) return "expired";
  if (message.includes("already used")) return "used";
  return "failed";
}

/** Signed in with the invited email: one click to join. */
export async function acceptInvite(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const token = String(form.get("token"));
  if (!looksLikeToken(token)) redirect(`/${locale}`);
  const { supabase } = await uid();
  const { data, error } = await supabase.rpc("accept_org_invite", { p_token: token });
  if (error || !data) inviteBack(locale, token, joinError(error?.message));
  redirect(`/${locale}/org?org=${data}&joined=1`);
}

export type InviteSignupState = { error?: string } | null;

/**
 * No account yet: set a password on the invite page and land inside the accelerator. The invitation
 * link already proves the person reads that inbox, so the account is confirmed straight away.
 */
export async function joinWithNewAccount(_: InviteSignupState, form: FormData): Promise<InviteSignupState> {
  const locale = asLocale(form.get("locale"));
  const token = String(form.get("token"));
  const password = String(form.get("password") ?? "");
  const preview = await invitePreview(token);
  if (!preview || preview.state !== "valid") return { error: "invite.errors.failed" };
  if (preview.has_account) return { error: "invite.errors.has_account" };
  const weak = passwordProblem(password);
  if (weak) return { error: weak };
  if (form.get("terms") !== "on") return { error: "auth.errors.terms_required" };
  if (!(await allow("signup"))) return { error: "auth.errors.too_many_attempts" };

  const supabase = await serverClient();
  const { data, error } = await supabase.auth.signUp({
    email: preview.email,
    password,
    options: { emailRedirectTo: `${SITE_URL}/auth/callback?next=${encodeURIComponent(`/${locale}/invite/${token}`)}`, data: { locale } },
  });
  if (error || !data.user) return { error: "invite.errors.signup_failed" };
  if ((data.user.identities?.length ?? 0) === 0) return { error: "invite.errors.has_account" };
  if (!data.session) {
    const { data: confirmed } = await adminClient().rpc("worker_confirm_invited_signup", { p_token: token, p_user: data.user.id });
    if (!confirmed) return { error: "invite.errors.signup_failed" };
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: preview.email, password });
    if (signInError) return { error: "invite.errors.signup_failed" };
  }
  const { data: orgId, error: joinErr } = await supabase.rpc("accept_org_invite", { p_token: token });
  if (joinErr || !orgId) return { error: `invite.errors.${joinError(joinErr?.message)}` };
  redirect(`/${locale}/org?org=${orgId}&joined=1`);
}

/** Signed in with another account: sign out and come back to the same invitation. */
export async function signOutForInvite(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const token = String(form.get("token"));
  const supabase = await serverClient();
  await supabase.auth.signOut();
  redirect(looksLikeToken(token) ? `/${locale}/invite/${token}` : `/${locale}`);
}
