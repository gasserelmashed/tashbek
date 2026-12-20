"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serverClient } from "../supabase/server";
import { allow } from "../rate-limit";
import { asLocale } from "../i18n";
import { cleanDetails } from "../post-templates";
import { COMPANY_ONLY_KINDS, POST_KINDS, POST_KINDS_BY_ACTOR, REACTIONS, REPORT_REASONS, isUuid, type FollowKind, type PostKind, type Reaction } from "../social";

// The social layer: posting as one of your identities, reacting, comments, polls, follows,
// reports and direct messages. The database (migration 0019) is the real guard: it checks who may
// speak as whom, keeps the counters, limits volume and hides reported posts. These actions validate,
// map its errors to messages people can read, and refresh the pages that changed.

async function session() {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, uid: (data?.claims?.sub as string | undefined) ?? null };
}

/** Database errors, as translation keys under social.errors. */
function errorKey(message: string | undefined): string {
  const m = message ?? "";
  if (m.includes("too many")) return "social.errors.too_many";
  if (m.includes("cannot post as this identity") || m.includes("row-level security")) return "social.errors.identity";
  if (m.includes("only a startup")) return "social.errors.company_only";
  if (m.includes("kind not allowed")) return "social.errors.kind_scope";
  if (m.includes("community outside")) return "social.errors.sector_scope";
  if (m.includes("bad details")) return "social.errors.invalid";
  if (m.includes("waiting for reply")) return "social.errors.waiting_reply";
  if (m.includes("declined")) return "social.errors.declined";
  if (m.includes("unknown sector")) return "social.errors.sectors";
  if (/\bown\b/.test(m)) return "social.errors.own";
  if (m.includes("not signed in")) return "social.errors.sign_in";
  if (m.includes("not found") || m.includes("forbidden")) return "social.errors.not_found";
  if (m.includes("image not yours")) return "social.errors.image";
  return "social.errors.generic";
}

/** A datetime-local value ("2026-12-20T18:30") read as Cairo time, returned as an ISO instant. */
async function cairoLocalToIso(value: string): Promise<string | null> {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // Cairo's offset at that moment (Egypt keeps summer time some years), from the runtime's zone data.
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(new Date(guess)).reduce<Record<string, string>>((a, p) => ({ ...a, [p.type]: p.value }), {});
  const asCairo = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  return new Date(guess - (asCairo - guess)).toISOString();
}

const optionalUrl = z.string().trim().max(500).refine((v) => v === "" || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v), "social.errors.url");

const postSchema = z.object({
  kind: z.enum(POST_KINDS),
  body: z.string().trim().min(1, "social.errors.empty").max(3000, "social.errors.too_long"),
  link_url: optionalUrl,
  image_path: z.string().regex(/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,80}$/).or(z.literal("")),
  sectors: z.array(z.string().max(60)).max(3, "social.errors.sectors"),
  role_id: z.string().refine((v) => v === "" || isUuid(v)),
  opportunity_id: z.string().refine((v) => v === "" || isUuid(v)),
  event_at: z.string().max(20),
  event_place: z.string().trim().max(200),
  poll: z.array(z.string().trim().max(80, "social.errors.poll_option")),
  visibility: z.enum(["public", "members"]),
});

export type PostState = { ok?: boolean; id?: string; held?: boolean; message?: string; field?: string } | null;

/** The identity a form picked: "company:<id>", "organization:<id>", "investor", "talent" or "team". */
function parseIdentity(raw: FormDataEntryValue | null) {
  const [kind, id] = String(raw ?? "").split(":");
  if (kind === "company" && isUuid(id)) return { actor_kind: "company", company_id: id, organization_id: null } as const;
  if (kind === "organization" && isUuid(id)) return { actor_kind: "organization", company_id: null, organization_id: id } as const;
  if (kind === "investor" || kind === "talent" || kind === "team") return { actor_kind: kind, company_id: null, organization_id: null } as const;
  return null;
}

export async function createPost(_: PostState, form: FormData): Promise<PostState> {
  const locale = asLocale(form.get("locale"));
  const { supabase, uid } = await session();
  if (!uid) return { message: "social.errors.sign_in" };
  const identity = parseIdentity(form.get("identity"));
  if (!identity) return { message: "social.errors.identity" };
  const parsed = postSchema.safeParse({
    kind: form.get("kind"),
    body: String(form.get("body") ?? ""),
    link_url: String(form.get("link_url") ?? ""),
    image_path: String(form.get("image_path") ?? ""),
    sectors: form.getAll("sectors").map(String).filter(Boolean),
    role_id: String(form.get("role_id") ?? ""),
    opportunity_id: String(form.get("opportunity_id") ?? ""),
    event_at: String(form.get("event_at") ?? ""),
    event_place: String(form.get("event_place") ?? ""),
    poll: [0, 1, 2, 3].map((i) => String(form.get(`poll_${i}`) ?? "")),
    visibility: form.get("visibility") === "members" ? "members" : "public",
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { message: issue?.message?.includes(".") ? issue.message : "social.errors.invalid", field: String(issue?.path[0] ?? "") };
  }
  const d = parsed.data;
  const kind = d.kind as PostKind;
  if (COMPANY_ONLY_KINDS.includes(kind) && !["company", "team"].includes(identity.actor_kind)) return { message: "social.errors.company_only" };
  if (!POST_KINDS_BY_ACTOR[identity.actor_kind].includes(kind)) return { message: "social.errors.kind_scope" };
  let rawDetails: unknown = null;
  try { rawDetails = JSON.parse(String(form.get("details") ?? "null")); } catch { rawDetails = null; }
  const guided = cleanDetails(identity.actor_kind, kind, rawDetails);
  if (guided.missing) return { message: "social.errors.details_required", field: guided.missing };
  const poll = d.poll.filter(Boolean);
  if (poll.length === 1) return { message: "social.errors.poll_two", field: "poll" };
  let eventAt: string | null = null;
  if (kind === "event") {
    eventAt = d.event_at ? await cairoLocalToIso(d.event_at) : null;
    if (!eventAt) return { message: "social.errors.event_time", field: "event_at" };
  }
  if (kind === "opportunity" && !d.opportunity_id) return { message: "social.errors.pick_opportunity", field: "opportunity_id" };

  const values: Record<string, unknown> = {
    author_id: uid,
    ...identity,
    kind,
    body: d.body,
    link_url: d.link_url || null,
    image_path: d.image_path || null,
    sectors: d.sectors,
    role_id: kind === "hiring" && d.role_id ? d.role_id : null,
    opportunity_id: kind === "opportunity" ? d.opportunity_id : null,
    event_at: eventAt,
    event_place: kind === "event" ? d.event_place || null : null,
    poll_options: poll.length >= 2 ? poll : null,
    visibility: d.visibility,
    ...(guided.details ? { details: guided.details } : {}),
  };
  let { data, error } = await supabase.from("posts").insert(values).select("id,hidden_at").single();
  // Before migration 0020 the details column doesn't exist yet: post without the guided answers.
  if (error && guided.details && /details/.test(error.message) && /does not exist|schema cache/.test(error.message)) {
    const plain = { ...values };
    delete plain.details;
    ({ data, error } = await supabase.from("posts").insert(plain).select("id,hidden_at").single());
  }
  if (error || !data) return { message: errorKey(error?.message) };
  revalidatePath(`/${locale}/feed`);
  const row = data as { id: string; hidden_at: string | null };
  return { ok: true, id: row.id, held: Boolean(row.hidden_at) };
}

export async function updatePost(_: PostState, form: FormData): Promise<PostState> {
  const locale = asLocale(form.get("locale"));
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return { message: "social.errors.not_found" };
  const body = String(form.get("body") ?? "").trim();
  if (!body) return { message: "social.errors.empty" };
  if (body.length > 3000) return { message: "social.errors.too_long" };
  const link = optionalUrl.safeParse(String(form.get("link_url") ?? ""));
  if (!link.success) return { message: "social.errors.url", field: "link_url" };
  const { supabase, uid } = await session();
  if (!uid) return { message: "social.errors.sign_in" };
  const { data, error } = await supabase.from("posts").update({ body, link_url: link.data || null }).eq("id", id).eq("author_id", uid).select("id");
  if (error || !data?.length) return { message: errorKey(error?.message ?? "not found") };
  revalidatePath(`/${locale}/posts/${id}`);
  revalidatePath(`/${locale}/feed`);
  return { ok: true, id };
}

export async function deletePost(id: string, locale: string): Promise<{ ok: boolean }> {
  if (!isUuid(id)) return { ok: false };
  const { supabase, uid } = await session();
  if (!uid) return { ok: false };
  const { data: row } = await supabase.from("posts").select("image_path").eq("id", id).eq("author_id", uid).maybeSingle();
  const { error } = await supabase.from("posts").delete().eq("id", id).eq("author_id", uid);
  if (error) return { ok: false };
  const image = (row as { image_path: string | null } | null)?.image_path;
  if (image) await supabase.storage.from("post-images").remove([image]);
  revalidatePath(`/${asLocale(locale)}/feed`);
  return { ok: true };
}

// ---------------------------------------------------------------- reactions, polls, comments

export async function reactToPost(id: string, kind: Reaction): Promise<{ reaction?: Reaction | null; error?: string }> {
  if (!isUuid(id) || !REACTIONS.includes(kind)) return { error: "social.errors.not_found" };
  const { supabase, uid } = await session();
  if (!uid) return { error: "social.errors.sign_in" };
  const { data, error } = await supabase.rpc("react_to_post", { p_post: id, p_kind: kind });
  if (error) return { error: errorKey(error.message) };
  return { reaction: (data as Reaction | null) ?? null };
}

export async function voteInPoll(id: string, option: number): Promise<{ ok?: boolean; error?: string }> {
  if (!isUuid(id) || !Number.isInteger(option) || option < 0 || option > 3) return { error: "social.errors.not_found" };
  const { supabase, uid } = await session();
  if (!uid) return { error: "social.errors.sign_in" };
  const { error } = await supabase.rpc("vote_in_poll", { p_post: id, p_option: option });
  return error ? { error: errorKey(error.message) } : { ok: true };
}

export type CommentState = { ok?: boolean; message?: string; at?: number } | null;

export async function addComment(_: CommentState, form: FormData): Promise<CommentState> {
  const locale = asLocale(form.get("locale"));
  const post = String(form.get("post_id") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!isUuid(post)) return { message: "social.errors.not_found" };
  if (!body) return { message: "social.errors.empty" };
  if (body.length > 1500) return { message: "social.errors.too_long" };
  const { supabase, uid } = await session();
  if (!uid) return { message: "social.errors.sign_in" };
  const identity = parseIdentity(form.get("identity"));
  const { error } = await supabase.rpc("add_post_comment", {
    p_post: post, p_body: body,
    p_actor_kind: identity?.actor_kind ?? null, p_company: identity?.company_id ?? null, p_org: identity?.organization_id ?? null,
  });
  if (error) return { message: errorKey(error.message) };
  revalidatePath(`/${locale}/posts/${post}`);
  return { ok: true, at: Date.now() };
}

export async function deleteComment(id: string, post: string, locale: string): Promise<{ ok: boolean }> {
  if (!isUuid(id)) return { ok: false };
  const { supabase, uid } = await session();
  if (!uid) return { ok: false };
  const { error } = await supabase.rpc("delete_post_comment", { p_comment: id });
  if (!error && isUuid(post)) revalidatePath(`/${asLocale(locale)}/posts/${post}`);
  return { ok: !error };
}

// ---------------------------------------------------------------- follows

const FOLLOW_KINDS: FollowKind[] = ["company", "organization", "person", "sector"];

export async function toggleFollow(kind: FollowKind, id: string): Promise<{ following?: boolean; error?: string }> {
  if (!FOLLOW_KINDS.includes(kind) || !id || id.length > 80 || (kind !== "sector" && !isUuid(id))) return { error: "social.errors.not_found" };
  const { supabase, uid } = await session();
  if (!uid) return { error: "social.errors.sign_in" };
  const { data, error } = await supabase.rpc("toggle_follow", { p_kind: kind, p_id: id });
  if (error) return { error: errorKey(error.message) };
  return { following: Boolean(data) };
}

// ---------------------------------------------------------------- reports

export type ReportState = { ok?: boolean; message?: string } | null;

export async function reportContent(_: ReportState, form: FormData): Promise<ReportState> {
  const post = String(form.get("post_id") ?? "");
  const comment = String(form.get("comment_id") ?? "");
  const reason = String(form.get("reason") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 500);
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) return { message: "social.errors.reason" };
  if (!isUuid(post) && !isUuid(comment)) return { message: "social.errors.not_found" };
  const { supabase, uid } = await session();
  if (!uid) return { message: "social.errors.sign_in" };
  const { error } = await supabase.rpc("report_content", {
    p_post: isUuid(comment) ? null : post, p_comment: isUuid(comment) ? comment : null, p_reason: reason, p_note: note || null,
  });
  return error ? { message: errorKey(error.message) } : { ok: true };
}

// ---------------------------------------------------------------- messages

export type MessageState = { ok?: boolean; message?: string; at?: number } | null;

/** First message to a startup, an accelerator or a person; lands in the conversation. */
export async function startConversation(_: MessageState, form: FormData): Promise<MessageState> {
  const locale = asLocale(form.get("locale"));
  const kind = String(form.get("target_kind") ?? "");
  const id = String(form.get("target_id") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!["company", "organization", "person"].includes(kind) || !isUuid(id)) return { message: "social.errors.not_found" };
  if (!body) return { message: "social.errors.empty" };
  if (body.length > 4000) return { message: "social.errors.too_long" };
  if (!(await allow("form"))) return { message: "social.errors.too_many" };
  const { supabase, uid } = await session();
  if (!uid) return { message: "social.errors.sign_in" };
  const { data, error } = await supabase.rpc("start_conversation", { p_kind: kind, p_id: id, p_body: body });
  if (error || !data) {
    const key = errorKey(error?.message);
    return { message: key === "social.errors.not_found" ? "social.errors.cant_message" : key };
  }
  redirect(`/${locale}/messages/${data as string}`);
}

export async function sendMessage(_: MessageState, form: FormData): Promise<MessageState> {
  const locale = asLocale(form.get("locale"));
  const conv = String(form.get("conversation_id") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!isUuid(conv)) return { message: "social.errors.not_found" };
  if (!body) return { message: "social.errors.empty" };
  if (body.length > 4000) return { message: "social.errors.too_long" };
  const { supabase, uid } = await session();
  if (!uid) return { message: "social.errors.sign_in" };
  const { error } = await supabase.rpc("send_message", { p_conversation: conv, p_body: body });
  if (error) return { message: errorKey(error.message) };
  revalidatePath(`/${locale}/messages/${conv}`);
  revalidatePath(`/${locale}/messages`);
  return { ok: true, at: Date.now() };
}

export async function declineConversation(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const conv = String(form.get("conversation_id") ?? "");
  const { supabase, uid } = await session();
  if (uid && isUuid(conv)) await supabase.rpc("decline_conversation", { p_conversation: conv });
  redirect(`/${locale}/messages?declined=1`);
}

// ---------------------------------------------------------------- the platform team

export async function operatorModerate(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const kind = String(form.get("kind") ?? "");
  const id = String(form.get("id") ?? "");
  const hidden = form.get("hidden") === "1";
  const { supabase, uid } = await session();
  if (uid && (kind === "post" || kind === "comment") && isUuid(id)) {
    await supabase.rpc("operator_moderate", { p_kind: kind, p_id: id, p_hidden: hidden, p_reason: String(form.get("reason") ?? "").slice(0, 500) || null });
  }
  revalidatePath(`/${locale}/admin/social`);
  redirect(`/${locale}/admin/social?done=1`);
}

export async function operatorVerifyCompany(form: FormData) {
  const locale = asLocale(form.get("locale"));
  const id = String(form.get("company_id") ?? "");
  const verified = form.get("verified") === "1";
  const { supabase, uid } = await session();
  if (uid && isUuid(id)) {
    await supabase.rpc("operator_set_company_verified", { p_company: id, p_verified: verified, p_note: String(form.get("note") ?? "").slice(0, 500) || null });
  }
  revalidatePath(`/${locale}/admin/social`);
  redirect(`/${locale}/admin/social?verified=${verified ? 1 : 0}`);
}
