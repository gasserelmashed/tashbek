import { SUPABASE_URL } from "./supabase/env";
import { href, type Locale } from "./i18n";

// The social layer (migration 0019): who speaks, what they post, how people react, follow and talk.
// The database is the guard; these types mirror what its functions return.

export const POST_KINDS = ["update", "launch", "milestone", "hiring", "fundraising", "win", "ask", "event", "insight", "opportunity"] as const;
export type PostKind = (typeof POST_KINDS)[number];
/** Kinds only a startup (or the team) may post. */
export const COMPANY_ONLY_KINDS: PostKind[] = ["launch", "milestone", "hiring", "fundraising"];
/**
 * What each kind of account may post (mirrors private.post_kinds_for in migration 0020; a test keeps
 * the two equal). The database enforces it; the composer only offers these.
 */
export const POST_KINDS_BY_ACTOR: Record<"company" | "organization" | "investor" | "talent" | "team", readonly PostKind[]> = {
  company: ["update", "launch", "milestone", "hiring", "fundraising", "win", "ask", "event", "insight"],
  organization: ["update", "opportunity", "event", "win", "insight"],
  investor: ["insight", "event", "ask", "win"],
  talent: ["update", "insight", "ask", "win"],
  team: ["update", "launch", "milestone", "hiring", "fundraising", "win", "ask", "event", "insight", "opportunity"],
};
export const REACTIONS = ["clap", "insight", "support", "collab"] as const;
export type Reaction = (typeof REACTIONS)[number];
export const REACTION_EMOJI: Record<Reaction, string> = { clap: "👏", insight: "💡", support: "🤝", collab: "🚀" };
export const ACTOR_KINDS = ["company", "organization", "investor", "talent", "team"] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number] | "member";
export const REPORT_REASONS = ["spam", "abuse", "fake", "other"] as const;

export type Actor = {
  kind: ActorKind;
  id: string;
  name: string | null;
  headline?: string | null;
  avatar?: string | null;
  slug?: string | null;
  verified?: boolean;
  sectors?: string[];
  org_kind?: string | null;
  investor_kind?: string | null;
  primary_role?: string | null;
};

export type FeedPost = {
  id: string;
  actor_kind: ActorKind;
  actor: Actor;
  kind: PostKind;
  body: string;
  link_url: string | null;
  image_path: string | null;
  sectors: string[];
  role_id: string | null;
  role_title: string | null;
  opportunity_id: string | null;
  opportunity_slug: string | null;
  opportunity_title_ar: string | null;
  opportunity_title_en: string | null;
  event_at: string | null;
  event_place: string | null;
  poll_options: string[] | null;
  poll_counts: number[] | null;
  my_vote: number | null;
  visibility: "public" | "members";
  reaction_count: number;
  comment_count: number;
  reactions: Partial<Record<Reaction, number>>;
  my_reaction: Reaction | null;
  created_at: string;
  edited_at: string | null;
  is_mine: boolean;
  following: boolean;
  hidden: boolean;
  /** Answers to the guided form (posts.details), when the post has them. */
  details?: Record<string, string | string[]> | null;
};

export type PostComment = { id: string; actor: Actor; body: string; created_at: string; is_mine: boolean; can_delete: boolean };

export type Identity = {
  actor_kind: Exclude<ActorKind, "member">; company_id: string | null; organization_id: string | null; card: Actor;
  /** Posting rules from my_posting_rules(): allowed kinds, allowed communities (null = any), first post reviewed. */
  kinds?: PostKind[]; sectors?: string[] | null; review_first?: boolean;
};

export type Community = { slug: string; name_ar: string; name_en: string; members: number; posts_30d: number; companies: number; joined: boolean };

export type Suggestion = { target_kind: "company" | "organization" | "person"; target_id: string; card: Actor; reason: string | null };

export type Conversation = {
  id: string; other_id: string; other: Actor; last_body: string | null; last_from_me: boolean | null; last_message_at: string;
  unread: number; is_request: boolean; waiting_reply: boolean; declined: boolean;
};

export type Message = { id: string; sender_id: string; body: string; created_at: string };

export type FollowKind = "company" | "organization" | "person" | "sector";

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

/** The name to show for whoever spoke; the team and plain members have no name of their own. */
export function actorName(a: Actor | null | undefined, t: (key: "social.team_name" | "social.member_name") => string) {
  if (!a) return t("social.member_name");
  if (a.name) return a.name;
  return a.kind === "team" ? t("social.team_name") : t("social.member_name");
}

/** Where an identity's page lives, if it has one. */
export function actorHref(locale: Locale, a: Actor | null | undefined): string | null {
  if (!a) return null;
  switch (a.kind) {
    case "company": return a.slug ? href(locale, `/companies/${encodeURIComponent(a.slug)}`) : null;
    case "organization": return a.slug ? href(locale, `/accelerators/${encodeURIComponent(a.slug)}`) : null;
    case "investor":
    case "talent": return href(locale, `/members/${a.id}`);
    default: return null;
  }
}

/** The follow target for an identity, matching private.actor_follow_key in the database. */
export function followTarget(a: Actor): { kind: FollowKind; id: string } | null {
  if (a.kind === "company") return { kind: "company", id: a.id };
  if (a.kind === "organization") return { kind: "organization", id: a.id };
  if (a.kind === "investor" || a.kind === "talent") return { kind: "person", id: a.id };
  return null;
}

export function postImageUrl(path: string | null) {
  return path ? `${SUPABASE_URL}/storage/v1/object/public/post-images/${path.split("/").map(encodeURIComponent).join("/")}` : null;
}

/** "3m", "5h", "2d" style, in the reader's language, falling back to a date after a week. */
export function timeAgo(locale: Locale, iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  const rtf = new Intl.RelativeTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en", { numeric: "auto", style: "short" });
  if (s < 60) return rtf.format(0, "second");
  if (s < 3600) return rtf.format(-Math.floor(s / 60), "minute");
  if (s < 86400) return rtf.format(-Math.floor(s / 3600), "hour");
  if (s < 7 * 86400) return rtf.format(-Math.floor(s / 86400), "day");
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn-ca-gregory" : "en-GB", { timeZone: "Africa/Cairo", day: "numeric", month: "short" }).format(new Date(iso));
}

/** Two letters for an avatar, from a name in any script. */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : [parts[0] ?? "?"];
  return letters.map((p) => Array.from(p)[0] ?? "").join("").toUpperCase();
}

// Grey steps only, so avatars stay inside the black-and-white palette. Every pair keeps AA contrast.
const AVATAR_TONES = ["bg-neutral-900 text-white", "bg-neutral-200 text-neutral-900", "bg-neutral-700 text-white", "bg-neutral-100 text-neutral-800", "bg-neutral-500 text-white"];
export function avatarTone(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
}

/** Turn bare links and #hashtags in a post into parts the renderer can link. */
export type BodyPart = { type: "text" | "link" | "tag"; value: string };
export function splitBody(body: string): BodyPart[] {
  const parts: BodyPart[] = [];
  const re = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])|(#[\p{L}\p{N}_]{2,40})/gu;
  let last = 0;
  for (const m of body.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) parts.push({ type: "text", value: body.slice(last, i) });
    parts.push(m[1] ? { type: "link", value: m[1] } : { type: "tag", value: m[2].slice(1) });
    last = i + m[0].length;
  }
  if (last < body.length) parts.push({ type: "text", value: body.slice(last) });
  return parts;
}

/** Feed scopes and the query string that asks for them. */
export const SCOPES = ["all", "following", "top"] as const;
export type Scope = (typeof SCOPES)[number];
