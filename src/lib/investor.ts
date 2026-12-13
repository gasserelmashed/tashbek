import { z } from "zod";

// Investor data on a company profile (table public.company_investor_profiles, migration 0015).
// Every field is optional. One definition list drives the form, the validation and the read-only panel,
// so a field added here shows up everywhere. Values mirror the database checks exactly.

export const CURRENCIES = ["EGP", "USD", "EUR", "GBP", "SAR", "AED", "KWD", "QAR", "BHD", "OMR", "JOD", "MAD", "TND", "NGN", "KES"] as const;
export const ENTITY_TYPES = ["llc", "joint_stock", "sole_proprietorship", "partnership", "foreign_holding", "non_profit", "other"] as const;
export const PRODUCT_STATUSES = ["concept", "prototype", "mvp", "beta", "launched", "scaling"] as const;
export const REVENUE_MODELS = ["subscription", "transaction_fee", "commission", "one_time_sale", "usage_based", "licensing", "advertising", "services", "other"] as const;
export const RAISE_ROUNDS = ["pre_seed", "seed", "bridge", "series_a", "series_b_plus", "grant", "other"] as const;
export const INSTRUMENTS = ["equity", "safe", "convertible_note", "revenue_based", "debt", "grant", "undecided"] as const;
export const INVESTOR_TYPES = ["angel", "vc", "corporate", "family_office", "accelerator", "government", "strategic", "crowdfunding"] as const;
/** Kinds of past rounds: the raise rounds plus the early ones. */
export const PAST_ROUNDS = ["friends_family", "angel", "pre_seed", "seed", "bridge", "series_a", "series_b_plus", "grant", "competition_prize", "other"] as const;

export type Currency = (typeof CURRENCIES)[number];

export type FieldKind =
  | "text" | "textarea" | "money" | "money_signed" | "usd" | "int" | "number" | "percent" | "date" | "url" | "select" | "multi" | "country" | "bool";

export type FieldDef = {
  key: string;
  kind: FieldKind;
  /** Text length limit. */
  max?: number;
  /** Numeric range (inclusive). */
  min?: number;
  maxValue?: number;
  /** Options for select and multi (also the message key group under investor.options). */
  options?: readonly string[];
  optionGroup?: string;
};

export type ListKey = "founders" | "monthly_metrics" | "funding_rounds";
export type SectionDef = { key: string; fields: FieldDef[]; list?: ListKey };

const text = (key: string, max: number): FieldDef => ({ key, kind: max > 200 ? "textarea" : "text", max });
const money = (key: string): FieldDef => ({ key, kind: "money" });
const usd = (key: string): FieldDef => ({ key, kind: "usd" });
const int = (key: string, maxValue = 1_000_000_000): FieldDef => ({ key, kind: "int", min: 0, maxValue });
const pct = (key: string, min = 0, maxValue = 100): FieldDef => ({ key, kind: "percent", min, maxValue });
const url = (key: string): FieldDef => ({ key, kind: "url" });
const date = (key: string): FieldDef => ({ key, kind: "date" });
const select = (key: string, options: readonly string[], optionGroup: string): FieldDef => ({ key, kind: "select", options, optionGroup });
const multi = (key: string, options: readonly string[], optionGroup: string, maxValue?: number): FieldDef => ({ key, kind: "multi", options, optionGroup, maxValue });

export const INVESTOR_SECTIONS: SectionDef[] = [
  {
    key: "traction",
    list: "monthly_metrics",
    fields: [
      date("metrics_as_of"),
      money("mrr"), money("arr"), money("revenue_last_12m"), money("revenue_last_fiscal_year"), money("revenue_forecast_next_12m"), money("gmv_monthly"),
      pct("mom_growth_pct", -100, 100000), pct("yoy_growth_pct", -100, 100000),
      int("total_customers"), int("paying_customers"), int("monthly_active_users"), int("registered_users"),
      pct("monthly_churn_pct"), pct("net_revenue_retention_pct", 0, 1000), pct("gross_margin_pct", -1000, 100),
      text("traction_highlights", 1500),
    ],
  },
  {
    key: "unit_economics",
    fields: [money("arpu"), money("avg_contract_value"), money("cac"), money("ltv"), { key: "payback_months", kind: "number", min: 0, maxValue: 600 }, pct("contribution_margin_pct", -1000, 100), int("sales_cycle_days", 3650)],
  },
  {
    key: "finances",
    fields: [
      money("monthly_burn"), money("cash_in_bank"), { key: "runway_months", kind: "number", min: 0, maxValue: 600 },
      { key: "is_profitable", kind: "bool" }, { key: "net_income_last_12m", kind: "money_signed" }, date("breakeven_target"),
    ],
  },
  {
    key: "raise",
    fields: [
      select("raise_round", RAISE_ROUNDS, "raise_round"), select("raise_instrument", INSTRUMENTS, "instrument"),
      money("raise_amount"), money("pre_money_valuation"), money("valuation_cap"), pct("discount_pct"),
      money("min_ticket"), money("committed_amount"), date("raise_close_date"),
      text("use_of_funds", 1500),
      pct("uof_product_pct"), pct("uof_marketing_pct"), pct("uof_team_pct"), pct("uof_operations_pct"), pct("uof_other_pct"),
      text("raise_milestones", 1500),
      multi("investor_types_sought", INVESTOR_TYPES, "investor_type"),
    ],
  },
  {
    key: "funding_history",
    list: "funding_rounds",
    fields: [money("total_raised"), pct("founders_ownership_pct"), pct("investors_ownership_pct"), pct("esop_pct"), text("cap_table_notes", 800)],
  },
  {
    key: "team",
    list: "founders",
    fields: [int("employees_full_time", 1_000_000), int("employees_part_time", 1_000_000), int("planned_hires_12m", 1_000_000), text("team_highlights", 1500), text("advisors", 1000), text("key_hires_needed", 600)],
  },
  {
    key: "product_market",
    fields: [
      text("problem", 1500), text("solution", 1500),
      select("product_status", PRODUCT_STATUSES, "product_status"), date("product_launch_date"),
      text("competitive_advantage", 1500), text("competitors", 1500),
      usd("tam_usd"), usd("sam_usd"), usd("som_usd"), text("market_notes", 1000),
      text("why_now", 1000), text("ip_notes", 800),
    ],
  },
  {
    key: "business_model",
    fields: [multi("revenue_models", REVENUE_MODELS, "revenue_model", 5), text("pricing", 800), text("go_to_market", 1500), text("key_partnerships", 1000)],
  },
  {
    key: "legal",
    fields: [text("legal_name", 200), select("entity_type", ENTITY_TYPES, "entity_type"), { key: "holding_country", kind: "country" }, date("incorporation_date")],
  },
  {
    key: "documents",
    fields: [url("pitch_deck_url"), url("data_room_url"), url("financial_model_url"), url("one_pager_url"), url("demo_url"), url("pitch_video_url"), text("exit_strategy", 1000), text("key_risks", 1000)],
  },
];

export const INVESTOR_FIELDS: FieldDef[] = INVESTOR_SECTIONS.flatMap((s) => s.fields);
export const LIST_LIMITS: Record<ListKey, number> = { founders: 8, monthly_metrics: 36, funding_rounds: 15 };

export type Founder = { name: string; role: string | null; linkedin_url: string | null; equity_pct: number | null; full_time: boolean | null };
export type MonthlyMetric = { month: string; revenue: number | null; customers: number | null; active_users: number | null; burn: number | null };
export type FundingRound = {
  round: (typeof PAST_ROUNDS)[number]; month: string | null; amount: number | null; instrument: (typeof INSTRUMENTS)[number] | null;
  post_money_valuation: number | null; lead_investor: string | null; investors: string | null;
};

/** A saved row (numbers may come back from the API as numbers or strings). */
export type InvestorProfile = Record<string, unknown> & {
  company_id: string;
  currency: Currency;
  founders: Founder[];
  monthly_metrics: MonthlyMetric[];
  funding_rounds: FundingRound[];
  updated_at: string;
};

// ------------------------------------------------------------------ parsing helpers

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** "١٢٬٥٠٠" or "12,500" or "12 500" -> 12500. Empty -> null. Anything else -> NaN. */
export function parseNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  let s = String(raw).trim();
  if (!s) return null;
  s = s.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d))).replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));
  s = s.replace(/[٬,\s_]/g, "").replace("٫", ".").replace(/%$/, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

const numberField = (min: number | undefined, max: number | undefined, integer: boolean) =>
  z.unknown().transform((v, ctx) => {
    const n = parseNumber(v);
    if (n === null) return null;
    if (Number.isNaN(n) || (integer && !Number.isInteger(n))) {
      ctx.addIssue({ code: "custom", message: integer ? "validation.whole_number" : "validation.number" });
      return z.NEVER;
    }
    if ((min !== undefined && n < min) || (max !== undefined && n > max)) {
      ctx.addIssue({ code: "custom", message: "validation.number_range" });
      return z.NEVER;
    }
    return n;
  });

const optText = (max: number) =>
  z.unknown().transform((v, ctx) => {
    const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
    if (!s) return null;
    if (s.length > max) {
      ctx.addIssue({ code: "custom", message: "validation.too_long" });
      return z.NEVER;
    }
    return s;
  });

const optUrl = z.unknown().transform((v, ctx) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return null;
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  if (!/^https?:\/\/[^\s]+\.[^\s]+$/i.test(withScheme)) {
    ctx.addIssue({ code: "custom", message: "validation.url" });
    return z.NEVER;
  }
  return withScheme;
});

const optDate = z.unknown().transform((v, ctx) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) {
    ctx.addIssue({ code: "custom", message: "validation.date" });
    return z.NEVER;
  }
  return s;
});

const MONTH = /^(19|20)\d{2}-(0[1-9]|1[0-2])$/;

const optEnum = <T extends readonly string[]>(options: T) =>
  z.unknown().transform((v, ctx) => {
    if (v === null || v === undefined || v === "") return null;
    if (typeof v !== "string" || !options.includes(v)) {
      ctx.addIssue({ code: "custom", message: "validation.invalid" });
      return z.NEVER;
    }
    return v as T[number];
  });

const optBool = z.unknown().transform((v) => (v === true || v === "yes" ? true : v === false || v === "no" ? false : null));

function fieldSchema(f: FieldDef): z.ZodType {
  switch (f.kind) {
    case "text": case "textarea": return optText(f.max ?? 200);
    case "money": case "usd": return numberField(0, 1e17, false);
    case "money_signed": return numberField(-1e17, 1e17, false);
    case "int": return numberField(f.min ?? 0, f.maxValue, true);
    case "number": case "percent": return numberField(f.min, f.maxValue, false);
    case "date": return optDate;
    case "url": return optUrl;
    case "select": return optEnum(f.options ?? []);
    case "country": return z.unknown().transform((v, ctx) => {
      if (!v) return null;
      if (typeof v !== "string" || !/^[A-Z]{2}$/.test(v)) { ctx.addIssue({ code: "custom", message: "validation.country" }); return z.NEVER; }
      return v;
    });
    case "bool": return optBool;
    case "multi": return z.array(z.enum(f.options as [string, ...string[]])).max(f.maxValue ?? 20, "validation.invalid").optional().transform((v) => (v?.length ? v : null));
  }
}

const blank = (o: Record<string, unknown>) => Object.values(o).every((v) => v === null || v === undefined || v === "" || v === false);

/** Fill keys the client left out with "" so every optional field parses as empty. */
function filled<T extends z.ZodType>(keys: string[], schema: T) {
  return z.preprocess(
    (v) => (v && typeof v === "object" && !Array.isArray(v) ? { ...Object.fromEntries(keys.map((k) => [k, ""])), ...v } : v),
    schema,
  );
}

const founderSchemaBase = z.object({
  name: optText(100), role: optText(100), linkedin_url: optUrl, equity_pct: numberField(0, 100, false), full_time: optBool,
});
const founderSchema = filled(Object.keys(founderSchemaBase.shape), founderSchemaBase);
const metricSchemaBase = z.object({
  month: z.unknown().transform((v) => (typeof v === "string" ? v.trim() : "")),
  revenue: numberField(0, 1e17, false), customers: numberField(0, 1e12, true), active_users: numberField(0, 1e12, true), burn: numberField(0, 1e17, false),
});
const metricSchema = filled(Object.keys(metricSchemaBase.shape), metricSchemaBase);
const roundSchemaBase = z.object({
  round: optEnum(PAST_ROUNDS), month: z.unknown().transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null)),
  amount: numberField(0, 1e17, false), instrument: optEnum(INSTRUMENTS), post_money_valuation: numberField(0, 1e17, false),
  lead_investor: optText(120), investors: optText(300),
});
const roundSchema = filled(Object.keys(roundSchemaBase.shape), roundSchemaBase);

function listSchema<T extends z.ZodType<Record<string, unknown>>>(item: T, max: number, check: (row: z.output<T>, ctx: z.RefinementCtx, i: number) => void) {
  const rows = z
    .array(item)
    .max(max, "validation.too_many_rows")
    .superRefine((list, ctx) => list.forEach((r, i) => check(r, ctx, i)));
  return z.preprocess(
    (v) => (Array.isArray(v) ? v.filter((r) => !(r && typeof r === "object" && blank(r as Record<string, unknown>))) : []),
    rows,
  );
}

const shape: Record<string, z.ZodType> = Object.fromEntries(INVESTOR_FIELDS.map((f) => [f.key, fieldSchema(f)]));

const investorObject = z
  .object({
    ...shape,
    currency: z.enum(CURRENCIES, { error: "validation.invalid" }),
    founders: listSchema(founderSchema, LIST_LIMITS.founders, (r, ctx, i) => {
      if (!r.name) ctx.addIssue({ code: "custom", path: [i, "name"], message: "validation.required" });
    }),
    monthly_metrics: listSchema(metricSchema, LIST_LIMITS.monthly_metrics, (r, ctx, i) => {
      if (!MONTH.test(r.month)) ctx.addIssue({ code: "custom", path: [i, "month"], message: "validation.month" });
    }).transform((rows) => [...new Map(rows.map((r) => [r.month, r])).values()].sort((a, b) => a.month.localeCompare(b.month))),
    funding_rounds: listSchema(roundSchema, LIST_LIMITS.funding_rounds, (r, ctx, i) => {
      if (!r.round) ctx.addIssue({ code: "custom", path: [i, "round"], message: "validation.required" });
      if (r.month && !MONTH.test(r.month)) ctx.addIssue({ code: "custom", path: [i, "month"], message: "validation.month" });
    }),
  })
  .superRefine((parsed, ctx) => {
    const v = parsed as Record<string, unknown>;
    const sum = (keys: string[]) => keys.reduce((s, k) => s + (typeof v[k] === "number" ? (v[k] as number) : 0), 0);
    if (sum(["founders_ownership_pct", "investors_ownership_pct", "esop_pct"]) > 100.01) {
      ctx.addIssue({ code: "custom", path: ["esop_pct"], message: "validation.total_over_100" });
    }
    if (sum(["uof_product_pct", "uof_marketing_pct", "uof_team_pct", "uof_operations_pct", "uof_other_pct"]) > 100.01) {
      ctx.addIssue({ code: "custom", path: ["uof_other_pct"], message: "validation.total_over_100" });
    }
  });

export const investorSchema = filled(
  [...INVESTOR_FIELDS.filter((f) => f.kind !== "multi").map((f) => f.key)],
  investorObject,
);

export type InvestorErrors = Record<string, string>;

/** Errors keyed by field ("mrr") or list cell ("founders.0.name"). */
export function investorErrors(error: z.ZodError): InvestorErrors {
  const out: InvestorErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_form";
    if (!out[key]) out[key] = issue.message.startsWith("validation.") ? issue.message : "validation.invalid";
  }
  return out;
}

// ------------------------------------------------------------------ form state <-> row

const numKinds = new Set<FieldKind>(["money", "money_signed", "usd", "int", "number", "percent"]);

/** A saved row (or nothing) to form state: every scalar a string so inputs stay controlled. */
export function investorToValues(row: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = { currency: (row?.currency as string) ?? "EGP" };
  for (const f of INVESTOR_FIELDS) {
    const v = row?.[f.key];
    if (f.kind === "multi") out[f.key] = Array.isArray(v) ? v : [];
    else if (f.kind === "bool") out[f.key] = v === true ? "yes" : v === false ? "no" : "";
    else out[f.key] = v === null || v === undefined ? "" : String(v);
  }
  const strRow = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === null || v === undefined ? "" : typeof v === "boolean" ? (v ? "yes" : "no") : String(v)]));
  for (const k of ["founders", "monthly_metrics", "funding_rounds"] as const) {
    out[k] = Array.isArray(row?.[k]) ? (row![k] as Record<string, unknown>[]).map(strRow) : [];
  }
  return out;
}

/** Number of answered fields (each list with at least one row counts once) and the total. */
export function investorProgress(values: Record<string, unknown> | null | undefined) {
  const total = INVESTOR_FIELDS.length + 3;
  if (!values) return { filled: 0, total, percent: 0 };
  let filled = 0;
  for (const f of INVESTOR_FIELDS) {
    const v = values[f.key];
    if (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== "") filled++;
  }
  for (const k of ["founders", "monthly_metrics", "funding_rounds"]) if (Array.isArray(values[k]) && (values[k] as unknown[]).length) filled++;
  return { filled, total, percent: Math.round((100 * filled) / total) };
}

export function sectionProgress(section: SectionDef, values: Record<string, unknown>) {
  const keys = section.fields.map((f) => f.key);
  let filled = keys.filter((k) => { const v = values[k]; return Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== ""; }).length;
  let total = keys.length;
  if (section.list) { total++; if (Array.isArray(values[section.list]) && (values[section.list] as unknown[]).length) filled++; }
  return { filled, total };
}

export const isNumericKind = (k: FieldKind) => numKinds.has(k);
