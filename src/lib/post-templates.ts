import type { PostKind } from "./social";

/**
 * Guided posting: each kind of account gets its own form for each kind of post, with points to cover
 * and multiple-choice fields, so a post says something specific instead of being an open text box.
 * The answers are stored in posts.details (migration 0020) and shown as a structured block on the post.
 * Labels live in messages under social.fields.<key> (label, options.<value>) and the points under
 * social.templates.<actor>.<kind>.points (an array).
 */
export type TemplateActor = "company" | "organization" | "investor" | "talent";
export type Field =
  | { key: string; type: "choice"; options: readonly string[]; required?: boolean }
  | { key: string; type: "multi"; options: readonly string[]; max: number; required?: boolean }
  | { key: string; type: "text"; max: number; required?: boolean };
export type Template = { fields: readonly Field[]; points: number };

const FORMAT = { key: "format", type: "choice", options: ["in_person", "online", "hybrid"], required: true } as const;
const TOPIC = { key: "topic", type: "choice", options: ["fundraising", "product", "growth", "hiring", "legal", "market"], required: true } as const;
const STAGES = { key: "stages", type: "multi", options: ["idea", "pre_seed", "seed", "series_a"], max: 3 } as const;

export const TEMPLATES: Record<TemplateActor, Partial<Record<PostKind, Template>>> = {
  company: {
    update: { points: 2, fields: [{ key: "update_topic", type: "choice", options: ["product", "team", "customers", "partnership", "other"], required: true }] },
    launch: { points: 3, fields: [
      { key: "launched", type: "text", max: 80, required: true },
      { key: "audience", type: "choice", options: ["businesses", "consumers", "government", "everyone"], required: true },
      { key: "markets", type: "multi", options: ["EG", "SA", "AE", "other_mena", "global"], max: 3 },
    ] },
    milestone: { points: 2, fields: [
      { key: "metric", type: "choice", options: ["users", "revenue", "customers", "partnership", "product", "team"], required: true },
      { key: "value", type: "text", max: 40 },
    ] },
    hiring: { points: 3, fields: [
      { key: "work_type", type: "choice", options: ["full_time", "part_time", "freelance", "cofounder", "internship"], required: true },
      { key: "place", type: "choice", options: ["remote", "onsite", "hybrid"], required: true },
      { key: "pay", type: "multi", options: ["salary", "equity", "revenue_share"], max: 3 },
    ] },
    fundraising: { points: 3, fields: [
      { key: "round", type: "choice", options: ["pre_seed", "seed", "series_a", "bridge", "grant"], required: true },
      { key: "instrument", type: "choice", options: ["equity", "safe", "convertible", "debt", "not_sure"] },
      { key: "looking_for", type: "multi", options: ["lead", "angels", "vc", "strategic"], max: 3, required: true },
      { key: "size", type: "choice", options: ["under_100k", "100k_500k", "500k_2m", "over_2m"] },
    ] },
    win: { points: 2, fields: [
      { key: "win_type", type: "choice", options: ["competition", "accelerator", "grant", "award", "customer"], required: true },
      { key: "program", type: "text", max: 80 },
    ] },
    ask: { points: 2, fields: [
      { key: "need", type: "choice", options: ["intro_investor", "intro_customer", "hiring_advice", "tech_advice", "legal_finance", "marketing", "feedback"], required: true },
      { key: "by_when", type: "choice", options: ["this_week", "this_month", "no_rush"] },
    ] },
    event: { points: 2, fields: [FORMAT, { key: "event_type", type: "choice", options: ["demo_day", "workshop", "meetup", "webinar", "launch_event"], required: true }] },
    insight: { points: 2, fields: [TOPIC] },
  },
  organization: {
    update: { points: 2, fields: [{ key: "program_news", type: "choice", options: ["applications_open", "cohort_announced", "graduation", "partnership", "other"], required: true }] },
    opportunity: { points: 2, fields: [STAGES] },
    event: { points: 2, fields: [FORMAT, { key: "event_type", type: "choice", options: ["demo_day", "workshop", "meetup", "webinar", "office_hours"], required: true }] },
    win: { points: 2, fields: [
      { key: "win_type", type: "choice", options: ["alumni_raised", "alumni_award", "alumni_launch", "program_award"], required: true },
      { key: "startup", type: "text", max: 80 },
    ] },
    insight: { points: 2, fields: [TOPIC] },
  },
  investor: {
    insight: { points: 3, fields: [{ key: "insight_type", type: "choice", options: ["thesis", "market_view", "advice", "lesson"], required: true }, STAGES] },
    ask: { points: 2, fields: [
      { key: "seeking", type: "choice", options: ["deal_flow", "co_investors", "founders", "advice"], required: true },
      STAGES,
      { key: "ticket", type: "choice", options: ["under_25k", "25k_100k", "100k_500k", "over_500k"] },
    ] },
    event: { points: 2, fields: [FORMAT, { key: "event_type", type: "choice", options: ["office_hours", "pitch_night", "workshop", "meetup", "webinar"], required: true }] },
    win: { points: 2, fields: [
      { key: "win_type", type: "choice", options: ["new_investment", "exit", "fund_close", "award"], required: true },
      { key: "company", type: "text", max: 80 },
    ] },
  },
  talent: {
    update: { points: 3, fields: [
      { key: "availability", type: "choice", options: ["full_time", "part_time", "few_hours", "advisor"], required: true },
      { key: "compensation", type: "multi", options: ["equity", "revenue_share", "paid"], max: 3, required: true },
      { key: "start", type: "choice", options: ["now", "within_month", "later"] },
    ] },
    insight: { points: 2, fields: [TOPIC] },
    ask: { points: 2, fields: [{ key: "need", type: "choice", options: ["find_team", "portfolio_feedback", "career_advice", "learning"], required: true }] },
    win: { points: 2, fields: [
      { key: "win_type", type: "choice", options: ["shipped_project", "certification", "award", "joined_startup"], required: true },
      { key: "what", type: "text", max: 80 },
    ] },
  },
};

export function templateFor(actor: string, kind: string): Template | null {
  return (TEMPLATES as Record<string, Partial<Record<string, Template>>>)[actor]?.[kind] ?? null;
}

export type Details = Record<string, string | string[]>;

/**
 * Keep only answers the template knows, in its allowed values and lengths. Returns the clean
 * details, or the key of the first required field left empty.
 */
export function cleanDetails(actor: string, kind: string, raw: unknown): { details: Details | null; missing?: string } {
  const tpl = templateFor(actor, kind);
  if (!tpl) return { details: null };
  const input = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: Details = {};
  for (const f of tpl.fields) {
    const v = input[f.key];
    if (f.type === "choice") {
      if (typeof v === "string" && f.options.includes(v)) out[f.key] = v;
    } else if (f.type === "multi") {
      const list = Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && f.options.includes(x)))].slice(0, f.max) : [];
      if (list.length) out[f.key] = list;
    } else {
      const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, f.max) : "";
      if (s) out[f.key] = s;
    }
    if (f.required && out[f.key] === undefined) return { details: null, missing: f.key };
  }
  return { details: Object.keys(out).length ? out : null };
}
