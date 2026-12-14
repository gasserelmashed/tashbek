"use server";

import { createElement } from "react";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { serverClient } from "../supabase/server";
import { adminClient } from "../supabase/admin";
import { SITE_URL } from "../supabase/env";
import { allow } from "../rate-limit";
import { asLocale, getT, type Locale } from "../i18n";
import { flattenErrors, type FieldErrors } from "../validation/company";
import { roleFormValues, roleSchema, talentFormValues, talentSchema } from "../talent";
import { sendTransactional } from "../email/send";
import { InvestorNoticeEmail } from "../email/investor-emails";

// Talent for equity: the person's own profile, a company's roles, applying, a company's interest,
// each side's answer, and the platform team hiding something. The database (migration 0017) is the
// real guard; these actions validate, send the emails and choose where to land.

async function session() {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, uid: (data?.claims?.sub as string | undefined) ?? null };
}

type Profile = { id: string; email: string | null; locale: string };

async function profileOf(id: string): Promise<Profile | null> {
  const { data } = await adminClient().from("profiles").select("id,email,locale").eq("id", id).maybeSingle();
  return (data as Profile | null) ?? null;
}

type Notice = { subject: string; heading: string; body: string; note?: string | null; meta?: string | null; cta: string; path: string; footer?: string | null };

async function emailTo(to: Profile | null, template: "talent_application" | "talent_interest" | "talent_accepted",
  build: (t: ReturnType<typeof getT>, locale: Locale) => Notice) {
  if (!to?.email) return;
  const locale = asLocale(to.locale);
  const e = build(getT(locale), locale);
  await sendTransactional({
    to: to.email, template, userId: to.id, subject: e.subject,
    email: createElement(InvestorNoticeEmail, { locale, heading: e.heading, body: e.body, note: e.note, meta: e.meta, cta: e.cta, url: `${SITE_URL}/${locale}${e.path}`, footer: e.footer }),
  });
}

const safeId = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  return /^[0-9a-f-]{36}$/i.test(s) ? s : "";
};

// ---------------------------------------------------------------- the talent's own profile

export type TalentState = { ok?: boolean; created?: boolean; errors?: FieldErrors; message?: string } | null;

export async function saveTalentProfile(_: TalentState, form: FormData): Promise<TalentState> {
  const locale = asLocale(form.get("locale"));
  if (!(await allow("form"))) return { message: "errors.too_many_attempts" };
  const { supabase, uid } = await session();
  if (!uid) return { message: "errors.generic" };

  const parsed = talentSchema.safeParse(talentFormValues(form));
  if (!parsed.success) return { errors: flattenErrors(parsed.error) };
  const existing = form.get("existing") === "1";
  if (!existing && form.get("consent") !== "on") return { errors: { consent: "validation.talent_consent" } };

  const { data: before } = await supabase.from("talent_profiles").select("user_id").eq("user_id", uid).maybeSingle();
  const { error } = await supabase.from("talent_profiles").upsert({ ...parsed.data, user_id: uid }, { onConflict: "user_id" });
  if (error) return { message: error.message.includes("unknown sector") ? "validation.sectors" : "errors.save_failed" };

  revalidatePath(`/${locale}/talent`);
  revalidatePath(`/${locale}/talent/profile`);
  return { ok: true, created: !before };
}

// ---------------------------------------------------------------- a company's roles

export type RoleState = { ok?: boolean; id?: string; errors?: FieldErrors; message?: string } | null;

export async function saveEquityRole(_: RoleState, form: FormData): Promise<RoleState> {
  const locale = asLocale(form.get("locale"));
  if (!(await allow("form"))) return { message: "errors.too_many_attempts" };
  const { supabase, uid } = await session();
  if (!uid) return { message: "errors.generic" };
  const { data: company } = await supabase.from("companies").select("id").eq("owner_id", uid).maybeSingle();
  if (!company) return { message: "talent.roles.need_company" };

  const parsed = roleSchema.safeParse(roleFormValues(form));
  if (!parsed.success) return { errors: flattenErrors(parsed.error) };
  const id = safeId(form.get("id"));
  const query = id
    ? supabase.from("equity_roles").update(parsed.data).eq("id", id).eq("company_id", company.id).select("id").maybeSingle()
    : supabase.from("equity_roles").insert({ ...parsed.data, company_id: company.id }).select("id").single();
  const { data, error } = await query;
  if (error || !data) return { message: "errors.save_failed" };

  updateTag("roles");
  revalidatePath(`/${locale}/roles`);
  revalidatePath(`/${locale}/settings/company/roles`);
  return { ok: true, id: data.id as string };
}

export async function setRoleStatus(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const id = safeId(form.get("id"));
  const status = form.get("status") === "closed" ? "closed" : "open";
  const back = (notice: string) => redirect(`/${locale}/settings/company/roles?notice=${notice}#roles`);
  const { supabase, uid } = await session();
  if (!uid || !id) back("failed");
  const { data, error } = await supabase.from("equity_roles").update({ status }).eq("id", id).select("id").maybeSingle();
  if (error || !data) back("failed");
  updateTag("roles");
  revalidatePath(`/${locale}/roles`);
  back(status === "closed" ? "role_closed" : "role_opened");
}

// ---------------------------------------------------------------- applying and showing interest

const CONNECT_ERRORS: Record<string, string> = {
  "no talent profile": "no_profile",
  "profile hidden": "hidden",
  "role not found": "role_missing",
  "own company": "own_company",
  "recently declined": "recently_declined",
  "too many requests": "too_many",
  "no company": "no_company",
  "talent not found": "talent_missing",
};
const errorKey = (message: string) => Object.entries(CONNECT_ERRORS).find(([m]) => message.includes(m))?.[1] ?? "failed";

export async function applyToRole(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const roleId = safeId(form.get("role_id"));
  const back = (notice: string) => redirect(`/${locale}/roles/${roleId}?apply=${notice}#apply`);
  if (!(await allow("form"))) back("too_many");
  const { supabase, uid } = await session();
  if (!uid) redirect(`/${locale}/login?next=/${locale}/roles/${roleId}`);
  const message = String(form.get("message") ?? "").trim().slice(0, 1000) || null;
  const { data: status, error } = await supabase.rpc("apply_to_equity_role", { p_role: roleId, p_message: message });
  if (error) back(errorKey(error.message));

  const { data: me } = await supabase.from("talent_profiles").select("display_name,headline").eq("user_id", uid!).maybeSingle();
  const { data: role } = await supabase.from("equity_roles").select("title,company_id").eq("id", roleId).maybeSingle();
  if (me && role) {
    after(async () => {
      const db = adminClient();
      const { data: c } = await db.from("companies").select("owner_id,company_name").eq("id", role.company_id).maybeSingle();
      if (!c) return;
      if (status === "pending") {
        await emailTo(await profileOf(c.owner_id as string), "talent_application", (t) => ({
          subject: t("email.talent.application_subject", { role: role.title as string }),
          heading: t("email.talent.application_heading", { name: me.display_name as string }),
          meta: me.headline as string | null,
          body: t("email.talent.application_body", { role: role.title as string }),
          note: message,
          cta: t("email.talent.application_cta"),
          path: "/settings/company/roles#people",
          footer: t("email.talent.footer"),
        }));
      } else if (status === "accepted") {
        await emailTo(await profileOf(c.owner_id as string), "talent_accepted", (t) => ({
          subject: t("email.talent.accepted_interest_subject", { name: me.display_name as string }),
          heading: t("email.talent.accepted_interest_subject", { name: me.display_name as string }),
          body: t("email.talent.accepted_interest_body"),
          cta: t("email.talent.application_cta"),
          path: "/settings/company/roles#people",
          footer: t("email.talent.footer"),
        }));
      }
    });
  }
  revalidatePath(`/${locale}/talent`);
  back(status === "accepted" ? "accepted" : "sent");
}

export async function expressInterest(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const talentId = safeId(form.get("talent_id"));
  const roleId = safeId(form.get("role_id")) || null;
  const back = (notice: string) => redirect(`/${locale}/talents/${talentId}?interest=${notice}#interest`);
  if (!(await allow("form"))) back("too_many");
  const { supabase, uid } = await session();
  if (!uid) redirect(`/${locale}/login?next=/${locale}/talents/${talentId}`);
  const message = String(form.get("message") ?? "").trim().slice(0, 1000) || null;
  const { data: status, error } = await supabase.rpc("express_talent_interest", { p_talent: talentId, p_role: roleId, p_message: message });
  if (error) back(errorKey(error.message));

  const { data: c } = await supabase.from("companies").select("company_name,one_liner").eq("owner_id", uid!).maybeSingle();
  const { data: role } = roleId ? await supabase.from("equity_roles").select("title").eq("id", roleId).maybeSingle() : { data: null };
  if (c) {
    after(async () => {
      const to = await profileOf(talentId);
      if (status === "pending") {
        await emailTo(to, "talent_interest", (t) => ({
          subject: t("email.talent.interest_subject", { company: c.company_name as string }),
          heading: t("email.talent.interest_heading", { company: c.company_name as string }),
          meta: [c.one_liner as string, role?.title as string | undefined].filter(Boolean).join(" · "),
          body: t("email.talent.interest_body"),
          note: message,
          cta: t("email.talent.interest_cta"),
          path: "/talent#invitations",
          footer: t("email.talent.footer"),
        }));
      } else if (status === "accepted") {
        await emailTo(to, "talent_accepted", (t) => ({
          subject: t("email.talent.accepted_application_subject", { company: c.company_name as string }),
          heading: t("email.talent.accepted_application_subject", { company: c.company_name as string }),
          body: t("email.talent.accepted_application_body"),
          cta: t("email.talent.interest_cta"),
          path: "/talent#applications",
          footer: t("email.talent.footer"),
        }));
      }
    });
  }
  back(status === "accepted" ? "accepted" : "sent");
}

/** Accept, decline or withdraw. `side` says which page to go back to. */
export async function respondToConnection(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const id = safeId(form.get("connection_id"));
  const status = String(form.get("status") ?? "");
  const side = form.get("side") === "company" ? "company" : "talent";
  const back = (notice: string) => redirect(side === "company"
    ? `/${locale}/settings/company/roles?notice=${notice}#people`
    : `/${locale}/talent?notice=${notice}#connections`);
  if (!["accepted", "declined", "withdrawn"].includes(status) || !id) back("failed");
  const { supabase, uid } = await session();
  if (!uid) back("failed");
  const { error } = await supabase.rpc("respond_talent_connection", { p_id: id, p_status: status });
  if (error) back("failed");

  if (status === "accepted") {
    const { data: x } = await supabase.from("talent_connections").select("talent_id,company_id,initiated_by").eq("id", id).maybeSingle();
    if (x) {
      after(async () => {
        const db = adminClient();
        const { data: c } = await db.from("companies").select("owner_id,company_name").eq("id", x.company_id).maybeSingle();
        const { data: tp } = await db.from("talent_profiles").select("display_name").eq("user_id", x.talent_id).maybeSingle();
        if (!c || !tp) return;
        if (x.initiated_by === "talent") {
          await emailTo(await profileOf(x.talent_id as string), "talent_accepted", (t) => ({
            subject: t("email.talent.accepted_application_subject", { company: c.company_name as string }),
            heading: t("email.talent.accepted_application_subject", { company: c.company_name as string }),
            body: t("email.talent.accepted_application_body"),
            cta: t("email.talent.interest_cta"),
            path: "/talent#applications",
            footer: t("email.talent.footer"),
          }));
        } else {
          await emailTo(await profileOf(c.owner_id as string), "talent_accepted", (t) => ({
            subject: t("email.talent.accepted_interest_subject", { name: tp.display_name as string }),
            heading: t("email.talent.accepted_interest_subject", { name: tp.display_name as string }),
            body: t("email.talent.accepted_interest_body"),
            cta: t("email.talent.application_cta"),
            path: "/settings/company/roles#people",
            footer: t("email.talent.footer"),
          }));
        }
      });
    }
  }
  revalidatePath(`/${locale}/talent`);
  revalidatePath(`/${locale}/settings/company/roles`);
  back(status);
}

// ---------------------------------------------------------------- the platform team

export async function operatorSetTalentHidden(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const kind = form.get("kind") === "role" ? "role" : "talent";
  const id = safeId(form.get("id"));
  const hidden = form.get("hidden") === "true";
  const reason = String(form.get("reason") ?? "").trim().slice(0, 1000) || null;
  const back = (notice: string) => redirect(`/${locale}/admin/talent?notice=${notice}#${kind === "role" ? "roles" : "people"}`);
  const { supabase } = await session();
  const { error } = await supabase.rpc("operator_set_talent_hidden", { p_kind: kind, p_id: id, p_hidden: hidden, p_reason: reason });
  if (error) back("failed");
  if (kind === "role") updateTag("roles");
  revalidatePath(`/${locale}/roles`);
  back(hidden ? "hidden" : "shown");
}
