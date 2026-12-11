"use server";

import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { serverClient } from "../supabase/server";
import { opportunitySchema } from "../validation/opportunity";
import { flattenErrors, type FieldErrors } from "../validation/company";
import { previewEligible } from "../jobs/matching";
import { kickWorker } from "../worker-kick";
import { asLocale } from "../i18n";
import type { Company, Opportunity } from "../types";

async function operator() {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub as string | undefined;
  if (!uid) throw new Error("not signed in");
  const { data: me } = await supabase.from("profiles").select("role").eq("id", uid).single();
  if (me?.role !== "operator") throw new Error("forbidden");
  return { supabase, uid };
}

export type OpportunityState = { errors?: FieldErrors; message?: string; id?: string; ok?: boolean } | null;

/** Create or update an opportunity; `publish` publishes it (matching starts on publish). */
export async function saveOpportunity(input: { id?: string; locale: string; values: Record<string, unknown>; publish: boolean }): Promise<OpportunityState> {
  const { supabase, uid } = await operator();
  const parsed = opportunitySchema.safeParse(input.values);
  if (!parsed.success) return { errors: flattenErrors(parsed.error) };
  const row: Record<string, unknown> = { ...parsed.data };
  if (input.publish) row.status = "published";

  let id = input.id;
  if (id) {
    const { error } = await supabase.from("opportunities").update(row).eq("id", id);
    if (error) return { message: error.message.includes("deadline") ? "admin.errors.deadline_past" : "errors.save_failed" };
  } else {
    const { data, error } = await supabase.from("opportunities").insert({ ...row, created_by: uid, status: input.publish ? "published" : "draft" }).select("id").single();
    if (error || !data) return { message: error?.message.includes("deadline") ? "admin.errors.deadline_past" : "errors.save_failed" };
    id = data.id as string;
  }
  updateTag("opportunities");
  revalidatePath(`/${asLocale(input.locale)}/admin/opportunities`);
  if (input.publish) after(kickWorker);
  return { ok: true, id };
}

export async function setOpportunityStatus(form: FormData) {
  const { supabase } = await operator();
  const id = String(form.get("id"));
  const status = String(form.get("status"));
  const locale = asLocale(form.get("locale"));
  if (!["published", "closed", "draft"].includes(status)) return;
  await supabase.from("opportunities").update({ status }).eq("id", id);
  updateTag("opportunities");
  revalidatePath(`/${locale}/admin/opportunities/${id}`);
  if (status === "published") after(kickWorker);
}

export async function rerunMatching(form: FormData) {
  const { supabase } = await operator();
  const id = String(form.get("id"));
  await supabase.rpc("operator_rerun_matching", { p_opportunity: id });
  revalidatePath(`/${asLocale(form.get("locale"))}/admin/opportunities/${id}`);
  after(kickWorker);
}

export type Preview = { count: number; top: { name: string; slug: string; score: number }[]; total: number; duplicates: { id: string; title: string; status: string }[] };

/** Rules-only preview of who would be matched, plus possible duplicates. Nothing is sent. */
export async function previewOpportunity(input: { id?: string; values: Record<string, unknown> }): Promise<Preview | { errors: FieldErrors }> {
  const { supabase } = await operator();
  const parsed = opportunitySchema.safeParse(input.values);
  if (!parsed.success) return { errors: flattenErrors(parsed.error) };
  const { data: companies } = await supabase.from("companies").select("*").eq("status", "active");
  const opp = { ...parsed.data, id: input.id ?? "preview" } as unknown as Opportunity;
  const eligible = previewEligible(opp, (companies ?? []) as Company[]);

  const words = parsed.data.title_ar.split(/\s+/).filter((w) => w.length > 3).slice(0, 3);
  let q = supabase.from("opportunities").select("id,title_ar,status,organizer_name").neq("status", "closed");
  if (input.id) q = q.neq("id", input.id);
  const { data: others } = await q;
  const org = parsed.data.organizer_name.trim().toLowerCase();
  const duplicates = (others ?? [])
    .filter((o) => o.organizer_name.trim().toLowerCase() === org || words.some((w) => o.title_ar.includes(w)))
    .slice(0, 5)
    .map((o) => ({ id: o.id as string, title: o.title_ar as string, status: o.status as string }));

  return {
    count: eligible.length,
    total: companies?.length ?? 0,
    top: eligible.slice(0, 20).map((e) => ({ name: e.company.company_name, slug: e.company.slug, score: Math.round(e.rule_score) })),
    duplicates,
  };
}

// ---------------------------------------------------------------- accelerators (organizations)

const back = (locale: string, notice: string) => redirect(`/${asLocale(locale)}/admin/organizations?notice=${notice}`);

/** Create an accelerator. Its members are linked afterwards by the email they signed up with. */
export async function createOrganization(form: FormData) {
  const { supabase } = await operator();
  const locale = String(form.get("locale"));
  const name = String(form.get("name") ?? "").trim();
  const website = String(form.get("website") ?? "").trim();
  if (name.length < 2 || name.length > 160 || (website && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(website))) back(locale, "org_invalid");
  const { error } = await supabase.from("organizations").insert({ name, website: website || null, can_publish: form.get("can_publish") === "on" });
  back(locale, error ? "org_failed" : "org_created");
}

/** Link an existing account (by its sign-up email) to an accelerator. Nothing is emailed. */
export async function addOrganizationMember(form: FormData) {
  const { supabase, uid } = await operator();
  const locale = String(form.get("locale"));
  const orgId = String(form.get("organization_id"));
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const { data: profile } = await supabase.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (!email || !profile) back(locale, "member_not_found");
  const { error } = await supabase.from("organization_members").insert({ organization_id: orgId, user_id: profile!.id, added_by: uid, role: form.get("role") === "member" ? "member" : "admin" });
  back(locale, error ? (error.code === "23505" ? "member_exists" : "member_failed") : "member_added");
}

export async function removeOrganizationMember(form: FormData) {
  const { supabase } = await operator();
  await supabase.from("organization_members").delete()
    .eq("organization_id", String(form.get("organization_id"))).eq("user_id", String(form.get("user_id")));
  back(String(form.get("locale")), "member_removed");
}

/** Whether the accelerator's programs go live without review (publishing starts matching emails to founders). */
export async function setOrganizationPublishing(form: FormData) {
  const { supabase } = await operator();
  await supabase.from("organizations").update({ can_publish: form.get("can_publish") === "true" }).eq("id", String(form.get("organization_id")));
  back(String(form.get("locale")), "org_updated");
}
