import type { Actor } from "./social";

// Weekly Tashbek: shared types and the reasons ("why you two") as sentences. The database
// (migration 0021) picks the pairs and stores each reason as a code; this file turns the codes
// into Arabic or English, so the same intro reads well in either language.

export const LOOKING_FOR = ["startups", "investors", "accelerators", "talent"] as const;
export type LookingFor = (typeof LOOKING_FOR)[number];

export const INTRO_KINDS = ["company", "organization", "investor", "talent"] as const;
export type IntroKind = (typeof INTRO_KINDS)[number];

export const INTRO_STATES = ["new", "waiting", "matched", "passed", "closed"] as const;
export type IntroState = (typeof INTRO_STATES)[number];

export const FEEDBACK = ["met", "useful", "not_useful"] as const;
export type Feedback = (typeof FEEDBACK)[number];

export type IntroReason = {
  k: string;
  s?: string[];
  v?: string | string[];
  slug?: string;
  ar?: string;
  en?: string;
  deadline?: string;
};

export type Intro = {
  id: string;
  week_start: string;
  other_id: string;
  other: Actor;
  other_ask: string | null;
  reasons: IntroReason[];
  source: "auto" | "team";
  team_note: string | null;
  state: IntroState;
  conversation_id: string | null;
  expires_at: string;
  matched_at: string | null;
  my_feedback: Feedback | null;
  created_at: string;
};

export type IntroSettings = {
  user_id: string;
  enabled: boolean;
  identity_kind: IntroKind;
  company_id: string | null;
  organization_id: string | null;
  looking_for: LookingFor[];
  weekly_ask: string | null;
  per_week: number;
  email_me: boolean;
};

/** Who each kind of account usually wants to meet: a good first answer, not a rule. */
export const DEFAULT_LOOKING_FOR: Record<IntroKind, LookingFor[]> = {
  company: ["investors", "talent", "accelerators", "startups"],
  organization: ["startups", "investors"],
  investor: ["startups", "accelerators"],
  talent: ["startups", "talent"],
};

type Translate = (key: string, values?: Record<string, string | number>) => string;

export type ReasonContext = {
  t: Translate;
  locale: "ar" | "en";
  sectorName: (slug: string) => string;
};

const list = (locale: "ar" | "en", items: string[]) =>
  new Intl.ListFormat(locale === "ar" ? "ar" : "en", { style: "long", type: "conjunction" }).format(items);

const asArray = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

/** Codes the app knows how to say. Anything else (an older or newer code) is skipped. */
export const REASON_CODES = [
  "raising", "seeks_funding", "invests_sector", "invests_open", "invests_stage", "invests_country", "in_your_sector",
  "stage", "same_country", "fills_role", "open_role", "fills_need", "needs_role", "open_to_cofound", "seeks_cofounder",
  "works_for_share", "knows_sector", "works_remote", "open_program", "fits_program", "supports_startups", "needs",
  "works_in", "peer_sector", "same_stage", "shared_need", "investor_for_cohort", "org_deal_flow", "coinvest", "cofounder_pair",
] as const;
const KNOWN = new Set<string>(REASON_CODES);

/** One reason as a sentence, or null when the code is unknown or its details are missing. */
export function reasonText(r: IntroReason, ctx: ReasonContext): string | null {
  if (!r || typeof r.k !== "string" || !KNOWN.has(r.k)) return null;
  const { t, locale } = ctx;
  const sectors = list(locale, (r.s ?? []).map(ctx.sectorName));
  const v = asArray(r.v);
  const values: Record<string, string> = { sectors };
  if (["stage", "invests_stage", "same_stage"].includes(r.k)) {
    if (!v[0]) return null;
    values.stage = t(`enums.stage.${v[0]}`);
  }
  if (["fills_role", "open_role", "fills_need", "needs_role", "cofounder_pair"].includes(r.k)) {
    if (!v[0]) return null;
    values.role = t(`talent.categories.${v[0]}`);
  }
  if (["needs", "shared_need"].includes(r.k)) {
    if (!v.length) return null;
    values.needs = list(locale, v.map((n) => t(`enums.need.${n}`)));
  }
  if (["open_program", "fits_program"].includes(r.k)) {
    const title = locale === "en" ? r.en || r.ar : r.ar || r.en;
    if (!title) return null;
    values.title = title;
  }
  if (r.s !== undefined && !r.s.length) return null;
  return t(`intros.reason.${r.k}`, values);
}

/** The sentences for an intro, most telling first, without repeats. */
export function reasonLines(reasons: IntroReason[] | null | undefined, ctx: ReasonContext, max = 4): string[] {
  const out: string[] = [];
  for (const r of reasons ?? []) {
    const line = reasonText(r, ctx);
    if (line && !out.includes(line)) out.push(line);
    if (out.length >= max) break;
  }
  return out;
}

/** The open program an intro points to, if any (for a link to it). */
export function programSlug(reasons: IntroReason[] | null | undefined): string | null {
  const r = (reasons ?? []).find((x) => (x.k === "open_program" || x.k === "fits_program") && typeof x.slug === "string");
  return r?.slug ?? null;
}

/** Intros of this week first (by state: new, matched, waiting), then everything older. */
export function sortIntros(intros: Intro[]): Intro[] {
  const order: Record<IntroState, number> = { new: 0, matched: 1, waiting: 2, closed: 3, passed: 4 };
  return [...intros].sort((a, b) =>
    b.week_start.localeCompare(a.week_start) || order[a.state] - order[b.state] || b.created_at.localeCompare(a.created_at));
}

/** The Cairo week (starting Sunday) of a moment, as YYYY-MM-DD, matching private.intro_week(). */
export function cairoWeekStart(at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })
    .formatToParts(at).reduce<Record<string, string>>((a, p) => ({ ...a, [p.type]: p.value }), {});
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  const d = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

/** Can this intro still be answered? */
export function introOpen(intro: Pick<Intro, "expires_at">, now = Date.now()): boolean {
  return new Date(intro.expires_at).getTime() > now;
}
