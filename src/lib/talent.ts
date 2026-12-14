import { z } from "zod";

// Talent for equity (migration 0017): people who join a startup for a share instead of a salary,
// and the roles startups offer that way. Values mirror the Postgres checks exactly.

export const TALENT_CATEGORIES = ["engineering", "product", "design", "data", "marketing", "sales", "operations", "finance", "legal", "content", "other"] as const;
export const COMPENSATION_TYPES = ["equity", "revenue_share", "cofounder", "equity_plus_salary"] as const;
export const WORK_MODES = ["remote", "onsite", "hybrid"] as const;
export const CONNECTION_STATUSES = ["pending", "accepted", "declined", "withdrawn"] as const;

export type TalentCategory = (typeof TALENT_CATEGORIES)[number];
export type CompensationType = (typeof COMPENSATION_TYPES)[number];
export type WorkMode = (typeof WORK_MODES)[number];
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

export type TalentProfile = {
  user_id: string;
  display_name: string;
  headline: string | null;
  primary_role: TalentCategory;
  skills: string[];
  experience_years: number | null;
  availability_hours: number | null;
  compensation_types: CompensationType[];
  expectations: string | null;
  sectors: string[];
  work_modes: WorkMode[];
  country: string;
  city: string | null;
  bio: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  github_url: string | null;
  contact_email: string;
  phone: string | null;
  is_open: boolean;
  hidden_at: string | null;
  hidden_reason: string | null;
  created_at: string;
  updated_at: string;
};

/** What a company owner sees in the directory (public.talent_directory): no contact details. */
export type TalentCard = Pick<TalentProfile,
  "user_id" | "display_name" | "headline" | "primary_role" | "skills" | "experience_years" | "availability_hours"
  | "compensation_types" | "expectations" | "sectors" | "work_modes" | "country" | "city" | "bio" | "linkedin_url"
  | "portfolio_url" | "github_url" | "created_at">;

export type EquityRole = {
  id: string;
  company_id: string;
  title: string;
  description: string;
  category: TalentCategory;
  skills: string[];
  compensation_type: CompensationType;
  equity_min: number | null;
  equity_max: number | null;
  revenue_share_pct: number | null;
  vesting_note: string | null;
  hours_per_week: number | null;
  work_mode: WorkMode;
  city: string | null;
  status: "open" | "closed";
  hidden_at: string | null;
  hidden_reason: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
};

/** A connection as the company sees it (public.my_company_talent_connections). */
export type CompanyConnection = Omit<TalentCard, "user_id" | "created_at"> & {
  id: string; status: ConnectionStatus; initiated_by: "talent" | "company"; message: string | null;
  created_at: string; decided_at: string | null; role_id: string | null; role_title: string | null;
  talent_id: string; contact_email: string | null; phone: string | null;
};

/** A connection as the talent sees it (public.my_talent_connections). */
export type TalentConnection = {
  id: string; status: ConnectionStatus; initiated_by: "talent" | "company"; message: string | null;
  created_at: string; decided_at: string | null; role_id: string | null; role_title: string | null;
  company_id: string; company_name: string; company_slug: string; one_liner: string; founder_name: string;
  contact_email: string | null; phone: string | null;
};

// ---------------------------------------------------------------- validation

const optionalText = (max: number) =>
  z.string().trim().max(max, "validation.too_long").optional().transform((v) => (v ? v : null));

const optionalUrl = z.string().trim().max(300, "validation.too_long").optional()
  .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null))
  .refine((v) => v === null || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v), "validation.url");

const optionalInt = (min: number, max: number) => z.string().trim().optional()
  .transform((v) => toAsciiDigits(v ?? ""))
  .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max), "validation.number_range")
  .transform((v) => (v === "" ? null : Number(v)));

const optionalPercent = z.string().trim().optional()
  .transform((v) => toAsciiDigits(v ?? "").replace(/[%٪\s]/g, ""))
  .refine((v) => v === "" || (/^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0 && Number(v) <= 100), "validation.percent")
  .transform((v) => (v === "" ? null : Number(v)));

const pick = <T extends readonly string[]>(list: T, max: number) =>
  z.array(z.string()).max(max, "validation.too_long")
    .refine((a) => a.every((v) => (list as readonly string[]).includes(v)), "validation.invalid")
    .transform((a) => [...new Set(a)] as unknown as T[number][]);

/** Skills typed as one line, separated by commas (Arabic or Latin) or new lines. */
export function parseSkills(value: string | null | undefined): string[] {
  const out: string[] = [];
  for (const raw of (value ?? "").split(/[,،\n;؛]/)) {
    const s = raw.trim().replace(/\s+/g, " ").slice(0, 40);
    if (s && !out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out;
}

/** Arabic-Indic and Persian digits to 0-9, so people can type numbers on an Arabic keyboard. */
export function toAsciiDigits(value: string) {
  return value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/٫/g, ".");
}

const skillsField = (max: number) => z.string().optional()
  .transform((v) => parseSkills(v))
  .refine((a) => a.length <= max, "validation.too_many_skills");

export const talentSchema = z.object({
  display_name: z.string().trim().min(2, "validation.name_length").max(120, "validation.name_length"),
  headline: optionalText(140),
  primary_role: z.enum(TALENT_CATEGORIES, { message: "validation.required" }),
  skills: skillsField(20),
  experience_years: optionalInt(0, 60),
  availability_hours: optionalInt(1, 80),
  compensation_types: pick(COMPENSATION_TYPES, 4),
  expectations: optionalText(600),
  sectors: z.array(z.string().max(60)).max(12, "validation.too_long").transform((a) => [...new Set(a)]),
  work_modes: pick(WORK_MODES, 3),
  country: z.string().regex(/^[A-Z]{2}$/, "validation.country"),
  city: optionalText(80),
  bio: optionalText(1500),
  linkedin_url: optionalUrl,
  portfolio_url: optionalUrl,
  github_url: optionalUrl,
  contact_email: z.string().trim().toLowerCase().max(254, "validation.too_long").email("validation.email"),
  phone: z.string().trim().max(40, "validation.too_long").optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^[+0-9 ()-]{6,40}$/.test(v), "validation.phone"),
  is_open: z.boolean(),
});

export type TalentInput = z.output<typeof talentSchema>;

export const roleSchema = z.object({
  title: z.string().trim().min(3, "validation.role_title").max(120, "validation.role_title"),
  description: z.string().trim().min(10, "validation.role_description").max(3000, "validation.too_long"),
  category: z.enum(TALENT_CATEGORIES, { message: "validation.required" }),
  skills: skillsField(15),
  compensation_type: z.enum(COMPENSATION_TYPES, { message: "validation.required" }),
  equity_min: optionalPercent,
  equity_max: optionalPercent,
  revenue_share_pct: optionalPercent,
  vesting_note: optionalText(300),
  hours_per_week: optionalInt(1, 80),
  work_mode: z.enum(WORK_MODES, { message: "validation.required" }),
  city: optionalText(80),
  status: z.enum(["open", "closed"]),
}).superRefine((v, ctx) => {
  if (v.equity_min !== null && v.equity_max !== null && v.equity_min > v.equity_max) {
    ctx.addIssue({ code: "custom", path: ["equity_max"], message: "validation.equity_range" });
  }
  // The share is the point of the role: ask for it when the type needs it.
  const needsEquity = v.compensation_type === "equity" || v.compensation_type === "cofounder" || v.compensation_type === "equity_plus_salary";
  if (needsEquity && v.equity_min === null && v.equity_max === null) {
    ctx.addIssue({ code: "custom", path: ["equity_max"], message: "validation.equity_needed" });
  }
  if (v.compensation_type === "revenue_share" && v.revenue_share_pct === null) {
    ctx.addIssue({ code: "custom", path: ["revenue_share_pct"], message: "validation.revenue_share_needed" });
  }
});

export type RoleInput = z.output<typeof roleSchema>;

const str = (form: FormData, k: string) => {
  const v = form.get(k);
  return v === null ? undefined : String(v);
};

export function talentFormValues(form: FormData) {
  return {
    display_name: str(form, "display_name"), headline: str(form, "headline"), primary_role: str(form, "primary_role"),
    skills: str(form, "skills"), experience_years: str(form, "experience_years"), availability_hours: str(form, "availability_hours"),
    compensation_types: form.getAll("compensation_types").map(String), expectations: str(form, "expectations"),
    sectors: form.getAll("sectors").map(String), work_modes: form.getAll("work_modes").map(String),
    country: str(form, "country"), city: str(form, "city"), bio: str(form, "bio"),
    linkedin_url: str(form, "linkedin_url"), portfolio_url: str(form, "portfolio_url"), github_url: str(form, "github_url"),
    contact_email: str(form, "contact_email"), phone: str(form, "phone"),
    is_open: form.get("is_open") === "on",
  };
}

export function roleFormValues(form: FormData) {
  return {
    title: str(form, "title"), description: str(form, "description"), category: str(form, "category"), skills: str(form, "skills"),
    compensation_type: str(form, "compensation_type"), equity_min: str(form, "equity_min"), equity_max: str(form, "equity_max"),
    revenue_share_pct: str(form, "revenue_share_pct"), vesting_note: str(form, "vesting_note"), hours_per_week: str(form, "hours_per_week"),
    work_mode: str(form, "work_mode"), city: str(form, "city"), status: form.get("status") === "closed" ? "closed" : "open",
  };
}

// ---------------------------------------------------------------- display and fit

/** "5–15%", "10%", or null. */
export function shareText(role: Pick<EquityRole, "compensation_type" | "equity_min" | "equity_max" | "revenue_share_pct">): string | null {
  const pct = (n: number) => `${Number(n.toFixed(2))}%`;
  if (role.compensation_type === "revenue_share") return role.revenue_share_pct !== null ? pct(Number(role.revenue_share_pct)) : null;
  const lo = role.equity_min !== null ? Number(role.equity_min) : null;
  const hi = role.equity_max !== null ? Number(role.equity_max) : null;
  if (lo !== null && hi !== null) return lo === hi ? pct(lo) : `${Number(lo.toFixed(2))}–${pct(hi)}`;
  if (lo !== null) return `${pct(lo)}+`;
  if (hi !== null) return `≤ ${pct(hi)}`;
  return null;
}

type FitPerson = Pick<TalentCard, "primary_role" | "skills" | "compensation_types" | "work_modes" | "sectors" | "availability_hours">;
type FitRole = Pick<EquityRole, "category" | "skills" | "compensation_type" | "work_mode" | "hours_per_week"> & { sectors?: string[] };

/**
 * How well a person fits a role, 0 to 100, from what both filled in. Simple rules, no AI: the role's
 * field counts most, then shared skills, then the kind of share, sectors, work mode and hours. A
 * blank answer never counts against anyone.
 */
export function fitScore(person: FitPerson, role: FitRole): number {
  let score = 0;
  if (person.primary_role === role.category) score += 40;
  const mine = new Set(person.skills.map((s) => s.toLowerCase()));
  const wanted = role.skills.map((s) => s.toLowerCase());
  if (wanted.length) score += Math.round(25 * (wanted.filter((s) => mine.has(s)).length / wanted.length));
  else score += 10;
  if (!person.compensation_types.length || person.compensation_types.includes(role.compensation_type)) score += 15;
  if (!role.sectors?.length || !person.sectors.length || role.sectors.some((s) => person.sectors.includes(s))) score += 10;
  if (!person.work_modes.length || person.work_modes.includes(role.work_mode)) score += 5;
  if (!role.hours_per_week || !person.availability_hours || person.availability_hours >= role.hours_per_week) score += 5;
  return Math.min(100, score);
}

/** The sort order used on both sides: best fit first, then newest. */
export function byFit<T>(items: T[], score: (item: T) => number, created: (item: T) => string) {
  return [...items].sort((a, b) => score(b) - score(a) || created(b).localeCompare(created(a)));
}
