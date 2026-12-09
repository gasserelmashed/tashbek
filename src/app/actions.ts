"use server";
// Every write goes through here. Authorization is enforced again by row-level
// security and the SECURITY DEFINER functions in supabase/migrations.
import { refresh, updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/data";
import { isSegment } from "@/lib/segments";
import { serverClient } from "@/lib/supabase/server";
import type { CompensationShape, OpportunityTerms, OpportunityType, PersonTerms, RoleFacet, Stage } from "@/lib/types";

export type ActionResult = { error?: string; ok?: boolean; id?: string };

const friendly = (message: string) =>
  message.includes("intro credits") ? "You've used all 5 intro credits this month. Declined and expired requests give credits back."
  : message.includes("one_open_request") || message.includes("duplicate key") ? "You already have an open request for this."
  : message.includes("char_length") ? "Your message needs at least 80 characters."
  : message.includes("profiles_handle_key") ? "That handle is taken."
  : message.includes("organizations_slug_key") ? "A startup with that name already exists. Pick a different name."
  : message;

// Auth -----------------------------------------------------------------------

export async function signIn(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const db = await serverClient();
  const { error } = await db.auth.signInWithPassword({ email: String(form.get("email")), password: String(form.get("password")) });
  if (error) return { error: error.message };
  redirect(safeNext(form.get("next")));
}

export async function signUp(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const db = await serverClient();
  const segment = form.get("segment");
  const next = isSegment(segment) ? `/onboarding?as=${segment}` : "/onboarding";
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? (await headers()).get("origin") ?? "";
  const { data, error } = await db.auth.signUp({
    email: String(form.get("email")),
    password: String(form.get("password")),
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      data: isSegment(segment) ? { segment } : {},
    },
  });
  if (error) return { error: error.message };
  if (data.session) redirect(next);
  return { ok: true }; // email confirmation required
}

export async function signOut() {
  const db = await serverClient();
  await db.auth.signOut();
  redirect("/");
}

function safeNext(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/dashboard";
}

async function requireProfile() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (!viewer.profileId) redirect("/onboarding");
  return viewer as typeof viewer & { profileId: string };
}

// Onboarding -------------------------------------------------------------------

export interface OnboardingInput {
  name: string;
  headline: string;
  country: string;
  skills: string[];
  sectors: string[];
  facets: RoleFacet[];
  archetype: string;
  terms: PersonTerms | null;
}

export async function saveOnboarding(input: OnboardingInput): Promise<ActionResult> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in first." };
  const name = input.name.trim();
  if (name.length < 2) return { error: "Add your name." };
  if (input.facets.length === 0) return { error: "Pick at least one role." };
  const db = await serverClient();

  const fields = {
    full_name: name,
    headline: input.headline.trim() || null,
    country: input.country || null,
    skills: input.skills,
    sectors: input.sectors,
    archetype: input.archetype || null,
    last_active_at: new Date().toISOString(),
  };
  let profileId = viewer.profileId;
  if (profileId) {
    const { error } = await db.from("profiles").update(fields).eq("id", profileId);
    if (error) return { error: friendly(error.message) };
  } else {
    const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "member";
    const handle = `${base.length >= 3 ? base : `${base}-member`}-${crypto.randomUUID().slice(0, 4)}`;
    const { data, error } = await db.from("profiles").insert({ ...fields, handle, auth_user_id: viewer.userId }).select("id").single();
    if (error) return { error: friendly(error.message) };
    profileId = data.id;
  }

  const rows = input.facets.map((role) => ({
    profile_id: profileId,
    role,
    terms_json: (role === "builder" || role === "advisor") && input.terms ? input.terms : null,
  }));
  const { error: delErr } = await db.from("role_profiles").delete().eq("profile_id", profileId).not("role", "in", `(${input.facets.join(",")})`);
  if (delErr) return { error: delErr.message };
  const { error } = await db.from("role_profiles").upsert(rows, { onConflict: "profile_id,role" });
  if (error) return { error: error.message };

  updateTag("catalog");
  return { ok: true };
}

// Opportunities ----------------------------------------------------------------

export interface PublishInput {
  orgSlug: string | null;
  newStartup: { name: string; tagline: string; country: string; city: string; sector: string; stage: Stage } | null;
  type: OpportunityType;
  title: string;
  archetype: string;
  summary: string;
  skills: string[];
  remoteOk: boolean;
  terms: OpportunityTerms;
  gatedDetail: string;
  questions: string[];
}

export async function publishOpportunity(input: PublishInput): Promise<ActionResult> {
  await requireProfile();
  const db = await serverClient();

  let orgId: string | null = null;
  if (input.orgSlug) {
    const { data } = await db.from("organizations").select("id").eq("slug", input.orgSlug).single();
    orgId = data?.id ?? null;
  } else if (input.newStartup) {
    const s = input.newStartup;
    const slug = s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
    if (slug.length < 2) return { error: "Give your startup a name in Latin letters so it gets a link." };
    const { data, error } = await db.rpc("create_startup", {
      p_name: s.name.trim(), p_slug: slug, p_tagline: s.tagline.trim(), p_country: s.country, p_city: s.city.trim(), p_sector: s.sector, p_stage: s.stage,
    });
    if (error) return { error: friendly(error.message) };
    orgId = data as string;
  }
  if (!orgId) return { error: "Choose the startup this role is for." };

  const t = input.terms;
  const terms: OpportunityTerms = {
    equityMin: Number(t.equityMin), equityMax: Number(t.equityMax), vestingMonths: Number(t.vestingMonths), cliffMonths: Number(t.cliffMonths),
    cashComponent: t.cashComponent || null, hoursPerWeek: Number(t.hoursPerWeek), commitment: t.commitment, compensation: t.compensation as CompensationShape,
  };
  const { data, error } = await db.rpc("publish_opportunity", {
    p_org: orgId, p_type: input.type, p_title: input.title.trim(), p_archetype: input.archetype, p_summary: input.summary.trim(),
    p_skills: input.skills, p_remote_ok: input.remoteOk, p_terms: terms, p_questions: input.questions.filter((q) => q.trim()), p_gated_detail: input.gatedDetail,
  });
  if (error) return { error: friendly(error.message) };
  updateTag("catalog");
  return { ok: true, id: data as string };
}

// Intro requests -----------------------------------------------------------------

export async function requestIntro(opportunityId: string, message: string, answers: string[], nda: boolean): Promise<ActionResult> {
  await requireProfile();
  if (message.trim().length < 80) return { error: "Your message needs at least 80 characters." };
  const db = await serverClient();
  const { error } = await db.rpc("request_intro", { p_opportunity: opportunityId, p_message: message.trim(), p_answers: answers, p_nda: nda });
  if (error) return { error: friendly(error.message) };
  updateTag("catalog"); // applicant count
  return { ok: true };
}

export async function respondIntro(requestId: string, accept: boolean): Promise<ActionResult> {
  await requireProfile();
  const db = await serverClient();
  const { error } = await db.rpc("respond_intro", { p_request: requestId, p_accept: accept });
  if (error) return { error: friendly(error.message) };
  refresh();
  return { ok: true };
}

export async function logDisclosure(opportunityId: string) {
  const db = await serverClient();
  await db.rpc("log_disclosure", { p_opportunity: opportunityId });
}

// Messages -------------------------------------------------------------------------

export async function sendMessage(conversationId: string, body: string): Promise<ActionResult> {
  const viewer = await requireProfile();
  const text = body.trim();
  if (!text) return { error: "Write something first." };
  const db = await serverClient();
  const { error } = await db.from("messages").insert({ conversation_id: conversationId, sender_id: viewer.profileId, body: text.slice(0, 5000) });
  if (error) return { error: error.message };
  refresh();
  return { ok: true };
}
