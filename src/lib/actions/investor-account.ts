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
import { flattenErrors, type FieldErrors } from "../validation/company";
import { investorAccountSchema, investorFormValues, type AccessStatus, type InvestorKind } from "../investor-account";
import { sendTransactional } from "../email/send";
import { InvestorNoticeEmail } from "../email/investor-emails";

// Investor accounts: the investor's own profile, asking a company for its investor data, the
// company's answer, and the platform team's review. The database (migration 0016) is the real
// guard; these actions validate, send the emails and choose where to land.

async function session() {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, uid: (data?.claims?.sub as string | undefined) ?? null, email: (data?.claims?.email as string | undefined) ?? null };
}

type Profile = { id: string; email: string | null; locale: string };

async function profileOf(id: string): Promise<Profile | null> {
  const { data } = await adminClient().from("profiles").select("id,email,locale").eq("id", id).maybeSingle();
  return (data as Profile | null) ?? null;
}

async function emailTo(to: Profile | null, template: Parameters<typeof sendTransactional>[0]["template"],
  build: (t: ReturnType<typeof getT>, locale: Locale) => { subject: string; heading: string; body: string; note?: string | null; meta?: string | null; cta: string; path: string; footer?: string | null }) {
  if (!to?.email) return;
  const locale = asLocale(to.locale);
  const t = getT(locale);
  const e = build(t, locale);
  await sendTransactional({
    to: to.email, template, userId: to.id, subject: e.subject,
    email: createElement(InvestorNoticeEmail, { locale, heading: e.heading, body: e.body, note: e.note, meta: e.meta, cta: e.cta, url: `${SITE_URL}/${locale}${e.path}`, footer: e.footer }),
  });
}

// ---------------------------------------------------------------- the investor's own profile

export type InvestorAccountState = { ok?: boolean; created?: boolean; errors?: FieldErrors; message?: string } | null;

export async function saveInvestorAccount(_: InvestorAccountState, form: FormData): Promise<InvestorAccountState> {
  const locale = asLocale(form.get("locale"));
  if (!(await allow("form"))) return { message: "errors.too_many_attempts" };
  const { supabase, uid } = await session();
  if (!uid) return { message: "errors.generic" };

  const parsed = investorAccountSchema.safeParse(investorFormValues(form));
  if (!parsed.success) return { errors: flattenErrors(parsed.error) };
  if (form.get("consent") !== "on" && form.get("existing") !== "1") return { errors: { consent: "validation.investor_consent" } };

  const { data: before } = await supabase.from("investor_profiles").select("status").eq("user_id", uid).maybeSingle();
  const { error } = await supabase.from("investor_profiles").upsert({ ...parsed.data, user_id: uid }, { onConflict: "user_id" });
  if (error) return { message: error.message.includes("unknown sector") ? "validation.sectors" : "errors.save_failed" };

  const created = !before;
  const resubmitted = before?.status === "rejected";
  if (created || resubmitted) {
    const v = parsed.data;
    after(async () => {
      const { data: ops } = await adminClient().from("profiles").select("id,email,locale").eq("role", "operator").eq("is_seed", false);
      for (const op of (ops ?? []) as Profile[]) {
        await emailTo(op, "investor_application_new", (t, l) => ({
          subject: t("email.investor.new_subject", { name: v.display_name }),
          heading: t("email.investor.new_heading", { name: v.display_name }),
          meta: [t(`investorAccount.kinds.${v.kind}`), v.firm_name, countryName(l, v.country), v.contact_email].filter(Boolean).join(" · "),
          body: t("email.investor.new_body"),
          note: v.thesis ?? v.bio,
          cta: t("email.investor.new_cta"),
          path: "/admin/investors",
        }));
      }
    });
  }
  revalidatePath(`/${locale}/investor`);
  revalidatePath(`/${locale}/investor/profile`);
  return { ok: true, created };
}

// ---------------------------------------------------------------- asking a company for its data

const ACCESS_ERRORS: Record<string, string> = {
  "not a verified investor": "not_verified",
  "company not found": "company_missing",
  "own company": "own_company",
  "recently declined": "recently_declined",
  "too many requests": "too_many",
};

export async function requestInvestorAccess(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const slug = String(form.get("slug") ?? "");
  const back = (notice: string) => redirect(`/${locale}/companies/${encodeURIComponent(slug)}?access=${notice}#investor-access`);
  if (!(await allow("form"))) back("too_many");
  const { supabase, uid } = await session();
  if (!uid) redirect(`/${locale}/login?next=/${locale}/companies/${encodeURIComponent(slug)}`);

  const companyId = String(form.get("company_id") ?? "");
  const message = String(form.get("message") ?? "").trim().slice(0, 600) || null;
  const { data: status, error } = await supabase.rpc("request_investor_access", { p_company: companyId, p_message: message });
  if (error) {
    const key = Object.entries(ACCESS_ERRORS).find(([m]) => error.message.includes(m))?.[1] ?? "failed";
    back(key);
  }
  if (status === "pending") {
    const { data: me } = await supabase.from("investor_profiles").select("display_name,firm_name,kind").eq("user_id", uid!).maybeSingle();
    after(async () => {
      const db = adminClient();
      const { data: c } = await db.from("companies").select("owner_id,company_name").eq("id", companyId).maybeSingle();
      if (!c || !me) return;
      await emailTo(await profileOf(c.owner_id as string), "investor_access_request", (t) => ({
        subject: t("email.investor.request_subject", { company: c.company_name as string }),
        heading: t("email.investor.request_heading", { name: me.display_name as string }),
        meta: [t(`investorAccount.kinds.${me.kind as InvestorKind}`), me.firm_name as string | null].filter(Boolean).join(" · "),
        body: t("email.investor.request_body", { company: c.company_name as string }),
        note: message,
        cta: t("email.investor.request_cta"),
        path: "/settings/company/investors#access",
        footer: t("email.investor.request_footer"),
      }));
    });
  }
  revalidatePath(`/${locale}/investor`);
  back(status === "approved" ? "approved" : "sent");
}

// ---------------------------------------------------------------- the company's answer

export async function decideInvestorAccess(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const id = String(form.get("request_id") ?? "");
  const status = String(form.get("status") ?? "") as AccessStatus;
  const back = (notice: string) => redirect(`/${locale}/settings/company/investors?access=${notice}#access`);
  if (!["approved", "declined", "revoked"].includes(status)) back("failed");
  const { supabase, uid } = await session();
  if (!uid) back("failed");
  const { error } = await supabase.rpc("decide_investor_access", { p_request: id, p_status: status });
  if (error) back("failed");

  if (status === "approved") {
    const { data: req } = await supabase.from("investor_access_requests").select("investor_id,company:companies(company_name,slug)").eq("id", id).maybeSingle();
    const company = (req?.company ?? null) as unknown as { company_name: string; slug: string } | null;
    if (req && company) {
      after(async () => {
        await emailTo(await profileOf(req.investor_id as string), "investor_access_approved", (t) => ({
          subject: t("email.investor.approved_access_subject", { company: company.company_name }),
          heading: t("email.investor.approved_access_heading", { company: company.company_name }),
          body: t("email.investor.approved_access_body", { company: company.company_name }),
          cta: t("email.investor.approved_access_cta"),
          path: `/companies/${company.slug}#investor-data`,
        }));
      });
    }
  }
  const { data: c } = await supabase.from("companies").select("slug").eq("owner_id", uid!).maybeSingle();
  if (c) revalidatePath(`/${locale}/companies/${c.slug}`);
  back(status);
}

export async function setInvestorSharing(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const share = form.get("share") === "true";
  const back = (notice: string) => redirect(`/${locale}/settings/company/investors?access=${notice}#access`);
  const { supabase, uid } = await session();
  if (!uid) back("failed");
  const { data: company } = await supabase.from("companies").select("id,slug").eq("owner_id", uid!).maybeSingle();
  if (!company) back("failed");
  const { error } = await supabase.from("company_investor_profiles")
    .upsert({ company_id: company!.id, share_with_verified_investors: share }, { onConflict: "company_id" });
  if (error) back("failed");
  revalidatePath(`/${locale}/companies/${company!.slug}`);
  back(share ? "sharing_on" : "sharing_off");
}

// ---------------------------------------------------------------- the platform team's review

export async function decideInvestorApplication(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const userId = String(form.get("user_id") ?? "");
  const status = String(form.get("status") ?? "");
  const note = String(form.get("decision_note") ?? "").trim().slice(0, 2000) || null;
  const back = (notice: string) => redirect(`/${locale}/admin/investors?notice=${notice}`);
  if (!["approved", "rejected", "pending"].includes(status)) back("failed");
  const { supabase } = await session();
  const { error } = await supabase.rpc("decide_investor_application", { p_user: userId, p_status: status, p_note: note });
  if (error) back("failed");

  if ((status === "approved" || status === "rejected") && (form.getAll("notify").length === 0 || form.getAll("notify").includes("on"))) {
    after(async () => {
      await emailTo(await profileOf(userId), status === "approved" ? "investor_approved" : "investor_rejected", (t) => status === "approved"
        ? { subject: t("email.investor.verified_subject"), heading: t("email.investor.verified_heading"), body: t("email.investor.verified_body"), cta: t("email.investor.verified_cta"), path: "/investor" }
        : { subject: t("email.investor.rejected_subject"), heading: t("email.investor.rejected_heading"), body: t("email.investor.rejected_body"), note, cta: t("email.investor.rejected_cta"), path: "/investor/profile" });
    });
  }
  revalidatePath(`/${locale}/admin/investors`);
  back(status);
}
