"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { serverClient } from "../supabase/server";
import { companySchema, consentSchema, flattenErrors, type FieldErrors } from "../validation/company";
import { asLocale } from "../i18n";
import { allow } from "../rate-limit";

async function me() {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub as string | undefined;
  if (!uid) throw new Error("not signed in");
  return { supabase, uid };
}

// ---------------------------------------------------------------- company profile

export type CompanyState = { ok?: boolean; errors?: FieldErrors; message?: string } | null;

/** Create (onboarding) or update (settings) the founder's company. Input is the JSON form state. */
export async function saveCompany(input: { locale: string; mode: "create" | "update"; values: Record<string, unknown> }): Promise<CompanyState> {
  const locale = asLocale(input.locale);
  if (!(await allow("form"))) return { message: "errors.too_many_attempts" };
  const { supabase, uid } = await me();

  const parsed = companySchema.safeParse(input.values);
  const consent = input.mode === "create" ? consentSchema.safeParse(input.values) : null;
  if (!parsed.success || (consent && !consent.success)) {
    const errors = { ...(parsed.success ? {} : flattenErrors(parsed.error)), ...(consent && !consent.success ? flattenErrors(consent.error) : {}) };
    return { errors };
  }

  // Sector slugs must exist (the trigger checks too; this gives a field-level message).
  const { data: sectors } = await supabase.from("sectors").select("slug");
  const known = new Set((sectors ?? []).map((s) => s.slug));
  if (parsed.data.sectors.some((s) => !known.has(s))) return { errors: { sectors: "validation.sectors" } };

  if (input.mode === "create") {
    const { error } = await supabase.from("companies").insert({ ...parsed.data, owner_id: uid, consent_privacy_at: new Date().toISOString() });
    if (error) {
      if (error.code === "23505") redirect(`/${locale}/dashboard`);
      return { message: "errors.save_failed" };
    }
    await supabase.from("company_drafts").delete().eq("owner_id", uid);
    await supabase.from("profiles").update({ locale }).eq("id", uid);
    updateTag("companies");
    redirect(`/${locale}/dashboard?welcome=1`);
  }

  const { error } = await supabase.from("companies").update(parsed.data).eq("owner_id", uid);
  if (error) return { message: "errors.save_failed" };
  updateTag("companies");
  revalidatePath(`/${locale}/dashboard`);
  return { ok: true };
}

/** Onboarding autosave: one row per founder, written after each completed step. */
export async function saveDraft(step: number, data: Record<string, unknown>) {
  const { supabase, uid } = await me();
  await supabase.from("company_drafts").upsert({ owner_id: uid, step, data, updated_at: new Date().toISOString() });
}

// ---------------------------------------------------------------- matches and saved

export async function toggleSave(input: { opportunityId: string; matchId?: string | null; save: boolean; locale: string }) {
  const { supabase } = await me();
  const { data: company } = await supabase.from("companies").select("id").maybeSingle();
  if (!company) return { error: "errors.no_company" };
  if (input.save) {
    if (input.matchId) await supabase.rpc("match_action", { p_match: input.matchId, p_action: "save" });
    else await supabase.from("saved_opportunities").upsert({ company_id: company.id, opportunity_id: input.opportunityId }, { ignoreDuplicates: true });
  } else {
    await supabase.from("saved_opportunities").delete().eq("company_id", company.id).eq("opportunity_id", input.opportunityId);
  }
  revalidatePath(`/${asLocale(input.locale)}/saved`);
  return { ok: true };
}

const MatchActionSchema = z.object({ matchId: z.string().uuid(), action: z.enum(["view", "save", "dismiss", "useful", "not_useful"]) });

export async function matchAction(input: { matchId: string; action: string; locale: string }) {
  const parsed = MatchActionSchema.safeParse(input);
  if (!parsed.success) return { error: "errors.generic" };
  const { supabase } = await me();
  const { error } = await supabase.rpc("match_action", { p_match: parsed.data.matchId, p_action: parsed.data.action });
  if (error) return { error: "errors.generic" };
  if (parsed.data.action !== "view") revalidatePath(`/${asLocale(input.locale)}/matches`);
  return { ok: true };
}

export async function contactFor(slug: string) {
  const { supabase } = await me();
  const { data } = await supabase.rpc("company_contact", { p_slug: slug });
  return (data as string | null) ?? null;
}

// ---------------------------------------------------------------- notifications and settings

export async function markNotificationsRead(form: FormData) {
  const { supabase } = await me();
  const id = form.get("id");
  await supabase.rpc("mark_notifications_read", { p_id: typeof id === "string" && id ? id : null });
  revalidatePath(`/${asLocale(form.get("locale"))}/notifications`);
}

const SettingsSchema = z.object({
  notify_opportunity_matches: z.boolean(),
  notify_company_matches: z.boolean(),
  notify_deadline_reminders: z.boolean(),
  notify_weekly_digest: z.boolean(),
  email_cap_per_week: z.coerce.number().int().min(1).max(3),
  locale: z.enum(["ar", "en"]),
  resubscribe: z.boolean(),
});

export async function saveNotificationSettings(_: unknown, form: FormData) {
  const parsed = SettingsSchema.safeParse({
    notify_opportunity_matches: form.get("notify_opportunity_matches") === "on",
    notify_company_matches: form.get("notify_company_matches") === "on",
    notify_deadline_reminders: form.get("notify_deadline_reminders") === "on",
    notify_weekly_digest: form.get("notify_weekly_digest") === "on",
    email_cap_per_week: form.get("email_cap_per_week"),
    locale: form.get("email_locale"),
    resubscribe: form.get("resubscribe") === "on",
  });
  if (!parsed.success) return { error: "errors.generic" };
  const { supabase, uid } = await me();
  const { resubscribe, ...values } = parsed.data;
  const patch: Record<string, unknown> = { ...values };
  if (resubscribe) patch.marketing_unsubscribed_at = null;
  const { error } = await supabase.from("profiles").update(patch).eq("id", uid);
  if (error) return { error: "errors.save_failed" };
  revalidatePath(`/${asLocale(form.get("locale"))}/settings/notifications`);
  return { ok: true };
}

export async function deleteAccount(_: unknown, form: FormData) {
  const locale = asLocale(form.get("locale"));
  if (String(form.get("confirm") ?? "").trim().toUpperCase() !== "DELETE" && String(form.get("confirm") ?? "").trim() !== "حذف") {
    return { error: "settings.account.delete_confirm_error" };
  }
  const { supabase } = await me();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { error: "errors.generic" };
  await supabase.auth.signOut();
  updateTag("companies");
  redirect(`/${locale}?deleted=1`);
}

// ---------------------------------------------------------------- applications through Tashbek

const ApplySchema = z.object({ opportunityId: z.string().uuid(), note: z.string().max(1000).optional() });

/** Apply with the company profile. The accelerator sees the profile and contact email (the form says so). */
export async function applyToOpportunity(input: { opportunityId: string; note?: string; locale: string }) {
  const parsed = ApplySchema.safeParse(input);
  if (!parsed.success) return { error: "validation.too_long" };
  if (!(await allow("form"))) return { error: "errors.too_many_attempts" };
  const { supabase } = await me();
  const { error } = await supabase.rpc("apply_to_opportunity", { p_opportunity: parsed.data.opportunityId, p_note: parsed.data.note ?? null });
  if (error) {
    if (error.message.includes("company required")) return { error: "errors.no_company" };
    if (error.message.includes("deadline") || error.message.includes("not accepting")) return { error: "errors.applications_closed" };
    return { error: "errors.generic" };
  }
  revalidatePath(`/${asLocale(input.locale)}/dashboard`);
  return { ok: true };
}

export async function withdrawApplication(input: { opportunityId: string; locale: string }) {
  const { supabase } = await me();
  const { data, error } = await supabase.rpc("withdraw_application", { p_opportunity: input.opportunityId });
  if (error || data === false) return { error: "errors.withdraw_failed" };
  revalidatePath(`/${asLocale(input.locale)}/dashboard`);
  return { ok: true };
}
