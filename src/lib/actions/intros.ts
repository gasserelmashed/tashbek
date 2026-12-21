"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { serverClient } from "../supabase/server";
import { asLocale } from "../i18n";
import { isUuid } from "../social";
import { FEEDBACK, INTRO_KINDS, LOOKING_FOR, type Feedback, type IntroKind, type IntroState } from "../intros";

// Weekly Tashbek. The database (migration 0021) decides who is paired, keeps each answer private
// and opens the conversation on a match; these actions validate input and map its errors.

async function session() {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, uid: (data?.claims?.sub as string | undefined) ?? null };
}

function errorKey(message: string | undefined): string {
  const m = message ?? "";
  if (m.includes("bad identity")) return "intros.errors.identity";
  if (m.includes("talent profile paused")) return "intros.errors.talent_paused";
  if (m.includes("pick who to meet")) return "intros.errors.looking_for";
  if (m.includes("intro closed")) return "intros.errors.closed";
  if (m.includes("waiting for reply") || m.includes("declined")) return "intros.errors.cannot_message";
  if (m.includes("too many")) return "intros.errors.too_many";
  if (m.includes("empty")) return "intros.errors.empty";
  if (m.includes("not signed in")) return "intros.errors.sign_in";
  if (m.includes("cannot introduce")) return "intros.errors.cannot_introduce";
  if (m.includes("not eligible")) return "intros.errors.not_eligible";
  if (m.includes("pick two")) return "intros.errors.pick_two";
  if (m.includes("not found") || m.includes("forbidden")) return "intros.errors.not_found";
  return "intros.errors.generic";
}

export type IntroSettingsState = { ok: true; made: number } | { error: string } | null;

/** Turn Weekly Tashbek on or off and say who you want to meet. */
export async function saveIntroSettings(_: IntroSettingsState, form: FormData): Promise<IntroSettingsState> {
  const { supabase, uid } = await session();
  if (!uid) return { error: "intros.errors.sign_in" };
  const identity = String(form.get("identity") ?? "");
  const [kind, id] = identity.split(":");
  if (!(INTRO_KINDS as readonly string[]).includes(kind)) return { error: "intros.errors.identity" };
  const lookingFor = form.getAll("looking_for").map(String).filter((v) => (LOOKING_FOR as readonly string[]).includes(v));
  if (!lookingFor.length) return { error: "intros.errors.looking_for" };
  const ask = String(form.get("weekly_ask") ?? "").trim();
  if (ask.length > 160) return { error: "intros.errors.ask_too_long" };
  const perWeek = Number(form.get("per_week") ?? 2);
  const enabled = form.get("enabled") !== "off";
  const { data, error } = await supabase.rpc("save_intro_settings", {
    p_enabled: enabled,
    p_kind: kind as IntroKind,
    p_company: kind === "company" && isUuid(id) ? id : null,
    p_org: kind === "organization" && isUuid(id) ? id : null,
    p_looking_for: lookingFor,
    p_ask: ask || null,
    p_per_week: [1, 2, 3].includes(perWeek) ? perWeek : 2,
    p_email: form.get("email_me") === "on",
  });
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/[locale]/intros", "page");
  revalidatePath("/[locale]/feed", "page");
  return { ok: true, made: Number(data ?? 0) };
}

/** Yes, or not now. Returns the intro's state as the person now sees it. */
export async function answerIntro(id: string, yes: boolean): Promise<{ state?: IntroState; error?: string }> {
  if (!isUuid(id)) return { error: "intros.errors.not_found" };
  const { supabase, uid } = await session();
  if (!uid) return { error: "intros.errors.sign_in" };
  const { data, error } = await supabase.rpc("answer_intro", { p_intro: id, p_yes: Boolean(yes) });
  if (error) return { error: errorKey(error.message) };
  revalidatePath("/[locale]/intros", "page");
  return { state: data as IntroState };
}

export type IntroMessageState = { error: string } | null;

/** The first (or next) message to someone you matched with. Opens the conversation. */
export async function messageIntro(_: IntroMessageState, form: FormData): Promise<IntroMessageState> {
  const locale = asLocale(form.get("locale"));
  const id = String(form.get("intro_id") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!isUuid(id)) return { error: "intros.errors.not_found" };
  if (!body) return { error: "intros.errors.empty" };
  if (body.length > 4000) return { error: "intros.errors.too_long" };
  const { supabase, uid } = await session();
  if (!uid) return { error: "intros.errors.sign_in" };
  const { data, error } = await supabase.rpc("message_intro", { p_intro: id, p_body: body });
  if (error || !data) return { error: errorKey(error?.message) };
  revalidatePath("/[locale]/messages", "layout");
  redirect(`/${locale}/messages/${data}`);
}

export async function introFeedback(id: string, value: Feedback): Promise<{ ok?: boolean; error?: string }> {
  if (!isUuid(id) || !(FEEDBACK as readonly string[]).includes(value)) return { error: "intros.errors.not_found" };
  const { supabase, uid } = await session();
  if (!uid) return { error: "intros.errors.sign_in" };
  const { error } = await supabase.rpc("intro_feedback", { p_intro: id, p_value: value });
  if (error) return { error: errorKey(error.message) };
  return { ok: true };
}

// ---------------------------------------------------------------------------- the team

export async function operatorMakeIntro(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const a = String(form.get("a") ?? "");
  const b = String(form.get("b") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 500);
  const { supabase } = await session();
  if (!isUuid(a) || !isUuid(b) || a === b) redirect(`/${locale}/admin/intros?error=${encodeURIComponent("intros.errors.pick_two")}`);
  const { error } = await supabase.rpc("operator_make_intro", { p_a: a, p_b: b, p_note: note || null });
  if (error) redirect(`/${locale}/admin/intros?error=${encodeURIComponent(errorKey(error.message))}`);
  revalidatePath("/[locale]/admin/intros", "page");
  redirect(`/${locale}/admin/intros?made=1`);
}

export async function operatorRunRound(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const { supabase } = await session();
  const { data, error } = await supabase.rpc("operator_run_intro_round");
  if (error) redirect(`/${locale}/admin/intros?error=${encodeURIComponent(errorKey(error.message))}`);
  revalidatePath("/[locale]/admin/intros", "page");
  redirect(`/${locale}/admin/intros?ran=${Number(data ?? 0)}`);
}
