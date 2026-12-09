import type { Company } from "./types";

/** Company row to form state: nulls become empty strings so inputs stay controlled. */
export function companyToValues(c: Company): Record<string, unknown> {
  return {
    company_name: c.company_name, logo_url: c.logo_url, website: c.website ?? "", country: c.country, city: c.city ?? "",
    founded_year: c.founded_year ? String(c.founded_year) : "", legal_status: c.legal_status, registration_country: c.registration_country ?? "",
    team_size: c.team_size, one_liner: c.one_liner, sectors: c.sectors, business_model: c.business_model, stage: c.stage,
    customer_description: c.customer_description, target_markets: c.target_markets, revenue_status: c.revenue_status,
    funding_raised: c.funding_raised, currently_raising: c.currently_raising, needs: c.needs, needs_detail: c.needs_detail ?? "",
    what_we_offer: c.what_we_offer ?? "", languages: c.languages, founder_name: c.founder_name, founder_role: c.founder_role,
    contact_email: c.contact_email, phone: c.phone ?? "", is_public: c.is_public, allow_contact: c.allow_contact,
    consent_opportunity_emails: c.consent_opportunity_emails, consent_company_matches: c.consent_company_matches,
  };
}
