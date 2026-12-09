// Enumerations shared by the company form, the opportunity form and the matching engine.
// They mirror the Postgres enums exactly: any divergence silently breaks matching.

export const STAGES = ["idea", "prototype", "pre_revenue", "early_revenue", "growth"] as const;
export const LEGAL_STATUSES = ["not_registered", "in_progress", "registered"] as const;
export const TEAM_SIZES = ["1", "2_5", "6_10", "11_25", "26_50", "over_50"] as const;
export const REVENUE_BANDS = ["none", "under_10k", "10k_100k", "100k_1m", "over_1m"] as const;
export const FUNDING_BANDS = ["none", "under_50k", "50k_250k", "250k_1m", "1m_5m", "over_5m"] as const;
export const BUSINESS_MODELS = ["b2b", "b2c", "b2b2c", "marketplace", "saas", "hardware", "services", "deeptech"] as const;
export const NEEDS = [
  "funding", "co_founder", "technical_talent", "commercial_talent", "mentorship", "customers",
  "distribution_partner", "technical_partner", "workspace", "legal_support", "market_entry", "visibility",
] as const;
export const LANGUAGES = ["ar", "en", "fr"] as const;
export const OPPORTUNITY_TYPES = [
  "competition", "accelerator", "incubator", "grant", "expo", "conference", "bootcamp", "fellowship", "other",
] as const;
export const LOCATION_TYPES = ["online", "in_person", "hybrid"] as const;
export const COST_TO_APPLY = ["free", "paid"] as const;
export const BENEFIT_TYPES = [
  "cash_grant", "equity_investment", "in_kind", "workspace", "mentorship", "training", "market_access", "visibility", "credits",
] as const;
export const BENEFIT_BANDS = ["none", "under_10k", "10k_50k", "50k_250k", "over_250k"] as const;
export const OPPORTUNITY_STATUSES = ["draft", "published", "closed"] as const;

export type Stage = (typeof STAGES)[number];
export type LegalStatus = (typeof LEGAL_STATUSES)[number];
export type TeamSize = (typeof TEAM_SIZES)[number];
export type RevenueBand = (typeof REVENUE_BANDS)[number];
export type FundingBand = (typeof FUNDING_BANDS)[number];
export type BusinessModel = (typeof BUSINESS_MODELS)[number];
export type Need = (typeof NEEDS)[number];
export type Language = (typeof LANGUAGES)[number];
export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];
export type LocationType = (typeof LOCATION_TYPES)[number];
export type BenefitType = (typeof BENEFIT_TYPES)[number];
export type BenefitBand = (typeof BENEFIT_BANDS)[number];
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

// Countries offered in pickers (ISO 3166-1 alpha-2). Names come from Intl.DisplayNames in
// the active locale, so there is no hard-coded country copy. MENA first, then common markets.
export const COUNTRIES = [
  "EG", "SA", "AE", "JO", "MA", "TN", "DZ", "LB", "KW", "QA", "BH", "OM", "IQ", "PS", "LY", "SD", "YE", "SY", "MR",
  "TR", "NG", "KE", "ZA", "GH", "RW", "ET", "SN", "PK", "IN", "ID", "MY", "SG",
  "GB", "FR", "DE", "NL", "ES", "IT", "SE", "IE", "BE", "CH", "PT",
  "US", "CA", "BR", "MX", "AU", "JP", "KR", "CN",
] as const;

export function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}
