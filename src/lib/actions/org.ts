"use server";

import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { serverClient } from "../supabase/server";
import { opportunitySchema } from "../validation/opportunity";
import { flattenErrors } from "../validation/company";
import { kickWorker } from "../worker-kick";
import { asLocale } from "../i18n";
import { APPLICATION_STATUSES, type ApplicationStatus } from "../types";
import type { OpportunityState } from "./operator";

// Accelerator (organization member) actions. Row-level security and the opportunities trigger are
// the real guard: members only reach their own organization's rows, cannot publish without
// can_publish, and the organizer name is always the organization's.

async function member(orgId: string) {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub as string | undefined;
  if (!uid) throw new Error("not signed in");
  const { data: m } = await supabase.from("organization_members").select("organization:organizations(id,can_publish)")
    .eq("user_id", uid).eq("organization_id", orgId).maybeSingle();
  const org = (m?.organization ?? null) as unknown as { id: string; can_publish: boolean } | null;
  if (!org) throw new Error("forbidden");
  return { supabase, uid, org };
}

async function orgOfOpportunity(id: string) {
  const supabase = await serverClient();
  const { data } = await supabase.from("opportunities").select("organization_id").eq("id", id).maybeSingle();
  if (!data?.organization_id) throw new Error("forbidden");
  return member(data.organization_id as string);
}

const errorMessage = (msg = "") =>
  msg.includes("deadline") ? "admin.errors.deadline_past" : msg.includes("review") ? "org.errors.needs_review" : "errors.save_failed";

/** Create or update one of the organization's programs. "review" saves and asks the platform team to publish. */
export async function saveOrgOpportunity(input: {
  id?: string; locale: string; orgId: string; values: Record<string, unknown>; intent: "draft" | "publish" | "review";
}): Promise<OpportunityState> {
  const { supabase, uid, org } = await member(input.orgId);
  const parsed = opportunitySchema.safeParse(input.values);
  if (!parsed.success) return { errors: flattenErrors(parsed.error) };
  const { organization_id: _ignored, ...fields } = parsed.data;
  void _ignored;
  const row: Record<string, unknown> = { ...fields };
  const publish = input.intent === "publish" && org.can_publish;
  if (publish) row.status = "published";

  let id = input.id;
  if (id) {
    const { error } = await supabase.from("opportunities").update(row).eq("id", id).eq("organization_id", org.id);
    if (error) return { message: errorMessage(error.message) };
  } else {
    const { data, error } = await supabase.from("opportunities")
      .insert({ ...row, created_by: uid, organization_id: org.id, status: publish ? "published" : "draft" }).select("id").single();
    if (error || !data) return { message: errorMessage(error?.message) };
    id = data.id as string;
  }
  if (input.intent === "review") {
    const { error } = await supabase.rpc("request_opportunity_review", { p_opportunity: id });
    if (error) return { message: errorMessage(error.message), id };
  }
  updateTag("opportunities");
  revalidatePath(`/${asLocale(input.locale)}/org`);
  if (publish) after(kickWorker);
  return { ok: true, id };
}

export async function requestReview(form: FormData) {
  const id = String(form.get("id"));
  const locale = asLocale(form.get("locale"));
  const { supabase } = await orgOfOpportunity(id);
  const { error } = await supabase.rpc("request_opportunity_review", { p_opportunity: id });
  redirect(`/${locale}/org/opportunities/${id}?saved=${error ? "review_failed" : "review"}`);
}

/** Close a live program (stops new applications), or publish a draft where the organization may. */
export async function setOrgOpportunityStatus(form: FormData) {
  const id = String(form.get("id"));
  const status = String(form.get("status"));
  const locale = asLocale(form.get("locale"));
  const { supabase, org } = await orgOfOpportunity(id);
  if (status !== "closed" && !(status === "published" && org.can_publish)) return;
  await supabase.from("opportunities").update({ status }).eq("id", id);
  updateTag("opportunities");
  revalidatePath(`/${locale}/org/opportunities/${id}`);
  if (status === "published") after(kickWorker);
}

export async function deleteOrgDraft(form: FormData) {
  const id = String(form.get("id"));
  const locale = asLocale(form.get("locale"));
  const { supabase } = await orgOfOpportunity(id);
  await supabase.from("opportunities").delete().eq("id", id).eq("status", "draft");
  redirect(`/${locale}/org`);
}

/** Move an applicant through the review (new → shortlisted → accepted / rejected) with a private note. */
export async function reviewApplication(form: FormData) {
  const id = String(form.get("application_id"));
  const opportunityId = String(form.get("opportunity_id"));
  const locale = asLocale(form.get("locale"));
  const status = String(form.get("status")) as ApplicationStatus;
  if (!APPLICATION_STATUSES.includes(status)) return;
  const note = String(form.get("review_note") ?? "").slice(0, 2000);
  const { supabase } = await orgOfOpportunity(opportunityId);
  await supabase.rpc("review_application", { p_application: id, p_status: status, p_note: note });
  revalidatePath(`/${locale}/org/opportunities/${opportunityId}/applicants`);
}
