import type {
  BenefitBand, BenefitType, BusinessModel, FundingBand, Language, LegalStatus, LocationType, Need,
  OpportunityStatus, OpportunityType, RevenueBand, Stage, TeamSize,
} from "./taxonomy";

export type Company = {
  id: string;
  owner_id: string;
  slug: string;
  company_name: string;
  logo_url: string | null;
  website: string | null;
  country: string;
  city: string | null;
  founded_year: number | null;
  legal_status: LegalStatus;
  registration_country: string | null;
  team_size: TeamSize;
  one_liner: string;
  sectors: string[];
  business_model: BusinessModel[];
  stage: Stage;
  customer_description: string;
  target_markets: string[];
  revenue_status: RevenueBand;
  funding_raised: FundingBand;
  currently_raising: boolean;
  needs: Need[];
  needs_detail: string | null;
  what_we_offer: string | null;
  languages: Language[];
  founder_name: string;
  founder_role: string;
  contact_email: string;
  phone: string | null;
  is_public: boolean;
  allow_contact: boolean;
  consent_opportunity_emails: boolean;
  consent_company_matches: boolean;
  completeness: number;
  status: "active" | "inactive";
  created_at: string;
  updated_at: string;
};

/** The columns exposed by the public_companies view. */
export type PublicCompany = Omit<
  Company,
  | "owner_id" | "contact_email" | "phone" | "needs_detail" | "is_public" | "allow_contact"
  | "consent_opportunity_emails" | "consent_company_matches" | "completeness" | "status" | "registration_country"
  | "revenue_status" | "funding_raised"
>;

export type Opportunity = {
  id: string;
  slug: string;
  created_by: string;
  title_ar: string;
  title_en: string | null;
  type: OpportunityType;
  organizer_name: string;
  organizer_url: string | null;
  description_ar: string;
  description_en: string | null;
  application_url: string;
  deadline: string;
  starts_on: string | null;
  location_type: LocationType;
  location_country: string | null;
  location_city: string | null;
  cost_to_apply: "free" | "paid";
  benefit_types: BenefitType[];
  benefit_amount_band: BenefitBand | null;
  takes_equity: boolean;
  equity_percentage: string | null;
  eligible_sectors: string[] | null;
  eligible_stages: Stage[] | null;
  eligible_countries: string[] | null;
  eligible_business_models: BusinessModel[] | null;
  max_company_age_years: number | null;
  requires_legal_registration: boolean;
  max_funding_raised: FundingBand | null;
  max_revenue: RevenueBand | null;
  min_team_size: TeamSize | null;
  max_team_size: TeamSize | null;
  required_languages: Language[] | null;
  eligibility_notes: string | null;
  status: OpportunityStatus;
  organization_id: string | null;
  accepts_applications: boolean;
  review_requested_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Sector = { slug: string; name_ar: string; name_en: string; sort_order: number };

export type Match = {
  id: string;
  kind: "opportunity" | "company";
  company_id: string | null;
  opportunity_id: string | null;
  other_company_id: string | null;
  run_id: string | null;
  rule_score: number | null;
  ai_score: number | null;
  ai_reason_ar: string | null;
  ai_reason_en: string | null;
  ai_suggestion_ar: string | null;
  ai_first_step_ar: string | null;
  ai_concern: string | null;
  ai_error: string | null;
  is_competitor: boolean;
  passed_gate: boolean;
  state: "generated" | "suppressed" | "sent" | "viewed" | "saved" | "dismissed";
  feedback: "useful" | "not_useful" | null;
  model_version: string | null;
  created_at: string;
  sent_at: string | null;
  viewed_at: string | null;
};

export type Organization = { id: string; slug: string; name: string; website: string | null; can_publish: boolean; created_at: string };

export const APPLICATION_STATUSES = ["new", "shortlisted", "accepted", "rejected"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** One row of public.org_applicants(): the application plus the company fields an accelerator screens on. */
export type Applicant = {
  application_id: string; status: ApplicationStatus; note: string | null; review_note: string | null; applied_at: string;
  reviewed_at: string | null; company_id: string; company_name: string; slug: string; logo_url: string | null; website: string | null;
  one_liner: string; country: string; city: string | null; founded_year: number | null; stage: Stage; sectors: string[];
  business_model: BusinessModel[]; team_size: TeamSize; legal_status: LegalStatus; revenue_status: RevenueBand;
  funding_raised: FundingBand; currently_raising: boolean; needs: Need[]; customer_description: string;
  founder_name: string; founder_role: string; contact_email: string; phone: string | null; is_public: boolean; completeness: number;
};

export const ORG_KINDS = ["accelerator", "incubator", "vc", "corporate", "university", "government", "ngo", "other"] as const;
export type OrgKind = (typeof ORG_KINDS)[number];
export type OrgMemberRole = "admin" | "member";

/** One row of public.organization_applications (the public "join as an accelerator" form). */
export type OrgApplication = {
  id: string; org_name: string; kind: OrgKind; website: string | null; country: string; city: string | null;
  description: string; programs: string | null; contact_name: string; contact_role: string | null; contact_email: string;
  contact_phone: string | null; locale: "ar" | "en"; applicant_id: string | null; status: "pending" | "approved" | "rejected";
  decision_note: string | null; reviewed_at: string | null; organization_id: string | null; created_at: string;
};

/** public.org_invite_preview(): what the invite page shows for a link. */
export type InvitePreview = {
  organization_id: string; organization_name: string; email: string; role: OrgMemberRole;
  state: "valid" | "accepted" | "expired" | "revoked"; has_account: boolean; expires_at: string;
};
