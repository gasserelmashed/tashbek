// Stage 0 controlled vocabularies (PRD: Matching and recommendations).
// Versioned product decisions, not engineering details.
import type { Commitment, CompensationShape, OpportunityType, Stage } from "./types";

export const TAXONOMY_VERSION = "2026.12-v0";

export const STAGES: { id: Stage; label: string }[] = [
  { id: "idea", label: "Idea" },
  { id: "prototype", label: "Prototype" },
  { id: "pre-revenue", label: "Pre-revenue" },
  { id: "early-revenue", label: "Early revenue" },
  { id: "growth", label: "Growth" },
];

export const SECTORS: { id: string; label: string }[] = [
  { id: "fintech", label: "Fintech" },
  { id: "healthtech", label: "Healthtech" },
  { id: "edtech", label: "Edtech" },
  { id: "logistics", label: "Logistics" },
  { id: "agritech", label: "Agritech" },
  { id: "climate", label: "Climate" },
  { id: "proptech", label: "Proptech" },
  { id: "commerce", label: "Commerce" },
  { id: "devtools", label: "Developer tools" },
  { id: "mobility", label: "Mobility" },
  { id: "media", label: "Media" },
  { id: "hr-tech", label: "HR tech" },
];

export const COUNTRIES: { id: string; label: string }[] = [
  { id: "egypt", label: "Egypt" },
  { id: "uae", label: "UAE" },
  { id: "saudi-arabia", label: "Saudi Arabia" },
];

export const BUSINESS_MODELS = ["SaaS", "Marketplace", "Commerce", "Hardware", "Services", "Deep tech"];

export const ARCHETYPES: { id: string; label: string; side: "technical" | "commercial" | "specialist" }[] = [
  { id: "technical-cofounder", label: "Technical co-founder", side: "technical" },
  { id: "commercial-cofounder", label: "Commercial co-founder", side: "commercial" },
  { id: "product", label: "Product", side: "specialist" },
  { id: "design", label: "Design", side: "specialist" },
  { id: "growth", label: "Growth", side: "commercial" },
  { id: "operations", label: "Operations", side: "commercial" },
  { id: "domain-expert", label: "Domain expert", side: "specialist" },
];

export const COMMITMENTS: { id: Commitment; label: string }[] = [
  { id: "full-time", label: "Full-time" },
  { id: "part-time", label: "Part-time" },
  { id: "weekends", label: "Weekends" },
  { id: "advisory", label: "Advisory" },
];

export const COMPENSATION: { id: CompensationShape; label: string }[] = [
  { id: "equity-only", label: "Equity only" },
  { id: "equity-plus-stipend", label: "Equity + stipend" },
  { id: "revenue-share", label: "Revenue share" },
  { id: "deferred-cash", label: "Deferred cash" },
  { id: "cash-plus-equity", label: "Cash + equity" },
];

export const OPPORTUNITY_TYPES: { id: OpportunityType; label: string; blurb: string }[] = [
  { id: "co-founder", label: "Co-founder", blurb: "A partner who owns the company with you" },
  { id: "equity-contributor", label: "Equity contributor", blurb: "Builds a defined piece for a vesting stake" },
  { id: "revenue-share", label: "Revenue share", blurb: "Paid from revenue they help create" },
  { id: "advisor", label: "Advisor", blurb: "A few hours a month for a small vesting stake" },
  { id: "program", label: "Program", blurb: "Accelerator or incubator intake" },
  { id: "partnership", label: "Partnership", blurb: "Company-to-company collaboration" },
];

// Hierarchical skills (excerpt). Production target: 400–600 leaves with synonyms.
export const SKILLS: { id: string; label: string; group: string; side: "technical" | "commercial" | "specialist"; synonyms?: string[] }[] = [
  { id: "backend", label: "Backend engineering", group: "Engineering", side: "technical", synonyms: ["node", "django", "go"] },
  { id: "frontend", label: "Frontend engineering", group: "Engineering", side: "technical", synonyms: ["react", "next.js"] },
  { id: "mobile", label: "Mobile engineering", group: "Engineering", side: "technical", synonyms: ["flutter", "ios", "android"] },
  { id: "ml", label: "Machine learning", group: "Engineering", side: "technical", synonyms: ["ai", "data science"] },
  { id: "ship-solo", label: "Can build and ship a product alone", group: "Engineering", side: "technical" },
  { id: "devops", label: "Infrastructure & DevOps", group: "Engineering", side: "technical" },
  { id: "product-mgmt", label: "Product management", group: "Product", side: "specialist" },
  { id: "ux", label: "UX & product design", group: "Design", side: "specialist", synonyms: ["figma"] },
  { id: "brand", label: "Brand design", group: "Design", side: "specialist" },
  { id: "b2b-sales", label: "B2B sales", group: "Commercial", side: "commercial" },
  { id: "fundraising", label: "Fundraising", group: "Commercial", side: "commercial" },
  { id: "growth-mkt", label: "Growth marketing", group: "Commercial", side: "commercial", synonyms: ["performance marketing", "seo"] },
  { id: "partnerships", label: "Partnerships & BD", group: "Commercial", side: "commercial" },
  { id: "ops", label: "Operations", group: "Operations", side: "commercial" },
  { id: "finance", label: "Finance & modelling", group: "Operations", side: "specialist" },
  { id: "legal", label: "Corporate & startup law", group: "Specialist", side: "specialist" },
  { id: "healthcare", label: "Healthcare domain", group: "Specialist", side: "specialist" },
  { id: "supply-chain", label: "Supply chain domain", group: "Specialist", side: "specialist" },
  { id: "banking", label: "Banking & payments domain", group: "Specialist", side: "specialist" },
];

const index = <T extends { id: string; label: string }>(arr: T[]) =>
  Object.fromEntries(arr.map((x) => [x.id, x])) as Record<string, T>;

export const SKILL = index(SKILLS);
export const SECTOR = index(SECTORS);
export const STAGE = index(STAGES);
export const COUNTRY = index(COUNTRIES);
export const ARCHETYPE = index(ARCHETYPES);
export const OPP_TYPE = index(OPPORTUNITY_TYPES);
export const COMMITMENT = index(COMMITMENTS);
export const COMP = index(COMPENSATION);

export const label = (map: Record<string, { label: string }>, id?: string) => (id ? map[id]?.label ?? id : "");
