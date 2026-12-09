// Stage 1: hard filters. A company must pass every applicable check; a null criterion on the
// opportunity means that check is skipped.
//
// Sector and business model are NOT hard filters. They are labels the founder picks for
// themselves and often picks loosely or wrongly, so excluding on them drops good fits. They
// only rank candidates (score.ts) and are handed to the AI pass, which reads what the company
// actually does against what the opportunity actually targets and makes the call.
// Pure functions, no React and no request context, so jobs and unit tests can run them.

import type { Company, Opportunity } from "../types";
import { FUNDING_BANDS, REVENUE_BANDS, STAGES, TEAM_SIZES } from "../taxonomy";
import { MATCHING_THRESHOLD } from "../completeness";

export const MIN_DAYS_BEFORE_DEADLINE = 3;

/** Ordinal position of a band, so bands compare as "at or below". */
export const bandOrdinal = {
  funding: (v: string) => FUNDING_BANDS.indexOf(v as (typeof FUNDING_BANDS)[number]),
  revenue: (v: string) => REVENUE_BANDS.indexOf(v as (typeof REVENUE_BANDS)[number]),
  team: (v: string) => TEAM_SIZES.indexOf(v as (typeof TEAM_SIZES)[number]),
  stage: (v: string) => STAGES.indexOf(v as (typeof STAGES)[number]),
};

/** Self-declared labels: reported to the AI and the UI as signals, never used to exclude. */
export const SOFT_CHECKS = ["sector", "business_model"] as const;
export type SoftCheck = (typeof SOFT_CHECKS)[number];

export type FilterCheck =
  | "company_active" | "deadline" | "already_matched" | "sector" | "stage" | "country" | "business_model"
  | "company_age" | "legal_registration" | "funding_ceiling" | "revenue_ceiling" | "team_size" | "language" | "consent";

export type EligibilityCompany = Pick<
  Company,
  | "id" | "status" | "completeness" | "sectors" | "stage" | "country" | "business_model" | "founded_year"
  | "legal_status" | "funding_raised" | "revenue_status" | "team_size" | "languages" | "consent_opportunity_emails"
>;

export type EligibilityOpportunity = Pick<
  Opportunity,
  | "deadline" | "eligible_sectors" | "eligible_stages" | "eligible_countries" | "eligible_business_models"
  | "max_company_age_years" | "requires_legal_registration" | "max_funding_raised" | "max_revenue"
  | "min_team_size" | "max_team_size" | "required_languages"
>;

export type FilterOptions = {
  /** Today's date in Africa/Cairo as YYYY-MM-DD. */
  today: string;
  /** Companies (or opportunities) already matched for this pair. */
  alreadyMatched?: boolean;
  /** Skip checks that do not apply, e.g. the operator preview ignores already_matched. */
  skip?: FilterCheck[];
};

const overlaps = (a: readonly string[], b: readonly string[]) => a.some((x) => b.includes(x));

export function daysBetween(fromIso: string, toIso: string) {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

export function cairoToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Returns every failed hard check (empty when eligible), so the inspector can explain a rejection. */
export function failedChecks(opp: EligibilityOpportunity, c: EligibilityCompany, opts: FilterOptions): FilterCheck[] {
  const skip = new Set(opts.skip ?? []);
  const failed: FilterCheck[] = [];
  const check = (name: FilterCheck, pass: boolean) => {
    if (!skip.has(name) && !pass) failed.push(name);
  };
  const year = Number(opts.today.slice(0, 4));

  check("company_active", c.status === "active" && c.completeness >= MATCHING_THRESHOLD);
  check("deadline", daysBetween(opts.today, opp.deadline) >= MIN_DAYS_BEFORE_DEADLINE);
  check("already_matched", !opts.alreadyMatched);
  check("stage", opp.eligible_stages === null || opp.eligible_stages.includes(c.stage));
  check("country", opp.eligible_countries === null || opp.eligible_countries.includes(c.country));
  check("company_age", opp.max_company_age_years === null || c.founded_year === null || year - c.founded_year <= opp.max_company_age_years);
  check("legal_registration", !opp.requires_legal_registration || c.legal_status === "registered");
  check("funding_ceiling", opp.max_funding_raised === null || bandOrdinal.funding(c.funding_raised) <= bandOrdinal.funding(opp.max_funding_raised));
  check("revenue_ceiling", opp.max_revenue === null || bandOrdinal.revenue(c.revenue_status) <= bandOrdinal.revenue(opp.max_revenue));
  check(
    "team_size",
    (opp.min_team_size === null || bandOrdinal.team(c.team_size) >= bandOrdinal.team(opp.min_team_size)) &&
      (opp.max_team_size === null || bandOrdinal.team(c.team_size) <= bandOrdinal.team(opp.max_team_size)),
  );
  check("language", opp.required_languages === null || overlaps(opp.required_languages, c.languages));
  check("consent", c.consent_opportunity_emails === true);
  return failed;
}

/** Where the company's own labels differ from what the opportunity lists. Not disqualifying. */
export function softMismatches(
  opp: Pick<Opportunity, "eligible_sectors" | "eligible_business_models">,
  c: Pick<Company, "sectors" | "business_model">,
): SoftCheck[] {
  const out: SoftCheck[] = [];
  if (opp.eligible_sectors !== null && !overlaps(opp.eligible_sectors, c.sectors)) out.push("sector");
  if (opp.eligible_business_models !== null && !overlaps(opp.eligible_business_models, c.business_model)) out.push("business_model");
  return out;
}

export function isEligible(opp: EligibilityOpportunity, c: EligibilityCompany, opts: FilterOptions) {
  return failedChecks(opp, c, opts).length === 0;
}
