// Profile completeness, mirrored by private.company_completeness() in the database (which is
// the source of truth for the stored number). Each entry names the form field it links to, so
// the dashboard can point at the exact missing field rather than a generic prompt.

export type CompletenessInput = {
  company_name?: string | null;
  logo_url?: string | null;
  website?: string | null;
  country?: string | null;
  city?: string | null;
  founded_year?: number | null;
  legal_status?: string | null;
  team_size?: string | null;
  one_liner?: string | null;
  sectors?: string[] | null;
  business_model?: string[] | null;
  stage?: string | null;
  customer_description?: string | null;
  target_markets?: string[] | null;
  revenue_status?: string | null;
  funding_raised?: string | null;
  needs?: string[] | null;
  needs_detail?: string | null;
  what_we_offer?: string | null;
  languages?: string[] | null;
  founder_name?: string | null;
  founder_role?: string | null;
  contact_email?: string | null;
};

export const COMPLETENESS_WEIGHTS: Record<keyof CompletenessInput, number> = {
  company_name: 1, logo_url: 1, website: 1, country: 1, city: 1, founded_year: 1, legal_status: 1, team_size: 1,
  one_liner: 2, sectors: 1, business_model: 1, stage: 1, customer_description: 2, target_markets: 1,
  revenue_status: 1, funding_raised: 1, needs: 2, needs_detail: 1, what_we_offer: 2, languages: 1,
  founder_name: 1, founder_role: 1, contact_email: 1,
};

export const MATCHING_THRESHOLD = 60;
export const COMPANY_MATCHING_THRESHOLD = 70;

function filled(value: unknown) {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

export function completeness(company: CompletenessInput) {
  const keys = Object.keys(COMPLETENESS_WEIGHTS) as (keyof CompletenessInput)[];
  const total = keys.reduce((sum, k) => sum + COMPLETENESS_WEIGHTS[k], 0);
  const have = keys.reduce((sum, k) => sum + (filled(company[k]) ? COMPLETENESS_WEIGHTS[k] : 0), 0);
  const missing = keys
    .filter((k) => !filled(company[k]))
    .sort((a, b) => COMPLETENESS_WEIGHTS[b] - COMPLETENESS_WEIGHTS[a]);
  return { percent: Math.round((100 * have) / total), missing };
}
