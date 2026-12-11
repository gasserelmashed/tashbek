import type { Company, Opportunity } from "../types";

export function company(overrides: Partial<Company> = {}): Company {
  return {
    id: "c1", owner_id: "u1", slug: "paylink", company_name: "PayLink", logo_url: null, website: null,
    country: "EG", city: "Cairo", founded_year: 2022, legal_status: "registered", registration_country: "EG",
    team_size: "2_5", one_liner: "We build a payment gateway for small merchants in Egypt",
    sectors: ["fintech"], business_model: ["b2b", "saas"], stage: "early_revenue",
    customer_description: "Retail shops with 1-10 branches that currently take cash only",
    target_markets: ["EG", "SA"], revenue_status: "10k_100k", funding_raised: "under_50k", currently_raising: true,
    needs: ["funding", "distribution_partner"], needs_detail: null, what_we_offer: null, languages: ["ar", "en"],
    founder_name: "Mona", founder_role: "CEO", contact_email: "mona@example.com", phone: null,
    is_public: true, allow_contact: true, consent_opportunity_emails: true, consent_company_matches: false,
    completeness: 80, status: "active", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

export function opportunity(overrides: Partial<Opportunity> = {}): Opportunity {
  return {
    id: "o1", slug: "grant", created_by: "op", title_ar: "منحة", title_en: "Grant", type: "grant",
    organizer_name: "Org", organizer_url: null, description_ar: "وصف", description_en: null,
    application_url: "https://example.org/apply", deadline: "2027-02-01", starts_on: null,
    location_type: "online", location_country: null, location_city: null, cost_to_apply: "free",
    benefit_types: ["cash_grant"], benefit_amount_band: "10k_50k", takes_equity: false, equity_percentage: null,
    eligible_sectors: null, eligible_stages: null, eligible_countries: null, eligible_business_models: null,
    max_company_age_years: null, requires_legal_registration: false, max_funding_raised: null, max_revenue: null,
    min_team_size: null, max_team_size: null, required_languages: null, eligibility_notes: null,
    status: "published", organization_id: null, accepts_applications: false, review_requested_at: null,
    published_at: null, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}
