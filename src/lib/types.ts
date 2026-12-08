// Core domain types. Mirrors supabase/migrations/0001_init.sql.
// Key decision (PRD): one User, many RoleProfile facets — never separate account types.

export type RoleFacet = "founder" | "builder" | "advisor" | "investor" | "program_staff";

export type Stage = "idea" | "prototype" | "pre-revenue" | "early-revenue" | "growth";

export type Commitment = "full-time" | "part-time" | "weekends" | "advisory";

export type CompensationShape =
  | "equity-only"
  | "equity-plus-stipend"
  | "revenue-share"
  | "deferred-cash"
  | "cash-plus-equity";

export type OpportunityType =
  | "co-founder"
  | "equity-contributor"
  | "revenue-share"
  | "advisor"
  | "program"
  | "partnership";

export type OrgType = "startup" | "accelerator" | "incubator" | "fund" | "angel-group";

/** Verification tiers 0–4 (PRD: Trust, safety and regulatory posture). */
export type VerificationTier = 0 | 1 | 2 | 3 | 4;

/** Terms a builder declares: "so we only show you things that fit". */
export interface PersonTerms {
  hoursPerWeek: number;
  equityMin: number; // percent
  equityMax: number; // percent
  needsCash: boolean;
  earliestStart: string; // ISO date
  commitment: Commitment;
  compensation: CompensationShape[];
}

/** Terms every opportunity must carry before it can publish. */
export interface OpportunityTerms {
  equityMin: number;
  equityMax: number;
  vestingMonths: number;
  cliffMonths: number;
  cashComponent: string | null; // e.g. "EGP 8,000 / month stipend"; null = none
  hoursPerWeek: number;
  commitment: Commitment;
  compensation: CompensationShape;
}

export interface Person {
  handle: string;
  name: string;
  headline: string;
  location: string; // country
  timezone: string;
  languages: string[];
  roles: RoleFacet[];
  skills: string[]; // skill ids from taxonomy
  archetype: string; // role archetype id
  sectorsOfInterest: string[];
  stagePreference: Stage[];
  bio: string;
  portfolio: { label: string; url: string }[];
  verification: VerificationTier;
  completedCollaborations: number;
  responseRate: number; // 0–1
  medianReplyHours: number;
  terms?: PersonTerms; // required for anyone seeking opportunities
  lastActiveDaysAgo: number;
  inboundLoad: number; // open intro requests received
  compatibility?: CompatibilityAnswers;
}

export interface CompatibilityAnswers {
  hoursPerWeek: number;
  runwayMonths: number;
  riskTolerance: 1 | 2 | 3 | 4 | 5;
  decisionStyle: "consensus" | "domain-owner" | "ceo-decides";
  exitHorizonYears: number;
}

export interface Organization {
  slug: string;
  type: OrgType;
  name: string;
  tagline: string;
  country: string;
  city: string;
  sector?: string;
  stage?: Stage;
  model?: string;
  fundingStatus?: string;
  traction?: string;
  founded: number;
  team: { handle: string; role: string; equity?: number }[];
  needs?: string[]; // archetype ids
  verified: boolean; // company registration verified (tier 2)
  claimed: boolean; // for pre-seeded orgs
  milestones?: { date: string; text: string }[];
  // program-specific
  program?: {
    equityTaken: string;
    cohortSize: number;
    deadline: string;
    focus: string[];
    pastCompanies: string[];
    stipend?: string;
  };
  // fund-specific
  fund?: {
    chequeSize: string;
    stages: Stage[];
    sectors: string[];
  };
}

export interface Opportunity {
  id: string;
  orgSlug: string; // belongs to an organization, never a user
  type: OpportunityType;
  title: string;
  archetype: string;
  summary: string; // public
  gatedDetail: string; // released on accepted request (staged disclosure)
  skills: string[];
  terms: OpportunityTerms;
  remoteOk: boolean;
  postedDaysAgo: number;
  expiresInDays: number;
  applicants: number;
  questions: string[];
}
