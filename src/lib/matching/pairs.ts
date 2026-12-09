// Company-to-company matching. Harder than opportunity matching and noisier, so the bar is
// high and the volume low: adjacency, not similarity. Two fintechs selling the same thing to the
// same customers are competitors; a fintech and a logistics company serving the same merchants
// are partners.

import type { Company } from "../types";
import type { Need } from "../taxonomy";
import { COMPANY_MATCHING_THRESHOLD } from "../completeness";
import { bandOrdinal } from "./filters";

export type PairCompany = Pick<
  Company,
  | "id" | "status" | "completeness" | "consent_company_matches" | "what_we_offer" | "country" | "target_markets"
  | "sectors" | "business_model" | "stage" | "needs" | "needs_detail" | "customer_description" | "one_liner" | "updated_at"
>;

export type PairCheck = "self" | "consent" | "complete" | "active" | "already_matched" | "offer" | "geography";

export function pairFailedChecks(a: PairCompany, b: PairCompany, alreadyMatched: boolean): PairCheck[] {
  const failed: PairCheck[] = [];
  if (a.id === b.id) failed.push("self");
  if (!a.consent_company_matches || !b.consent_company_matches) failed.push("consent");
  if (a.completeness < COMPANY_MATCHING_THRESHOLD || b.completeness < COMPANY_MATCHING_THRESHOLD) failed.push("complete");
  if (a.status !== "active" || b.status !== "active") failed.push("active");
  if (alreadyMatched) failed.push("already_matched");
  if (!a.what_we_offer?.trim() && !b.what_we_offer?.trim()) failed.push("offer");
  const geo = a.country === b.country || b.target_markets.includes(a.country) || a.target_markets.includes(b.country);
  if (!geo) failed.push("geography");
  return failed;
}

/** Sectors that commonly partner. Shared customers count for more than shared sector. */
const ADJACENT: Record<string, string[]> = {
  fintech: ["ecommerce", "retail_tech", "logistics", "insurtech", "saas_enterprise", "proptech", "agritech", "hr_tech"],
  ecommerce: ["fintech", "logistics", "retail_tech", "media_content", "foodtech", "manufacturing"],
  logistics: ["ecommerce", "fintech", "retail_tech", "foodtech", "manufacturing", "agritech", "mobility"],
  retail_tech: ["fintech", "ecommerce", "logistics", "foodtech", "ai_ml"],
  healthtech: ["insurtech", "ai_ml", "saas_enterprise", "hr_tech"],
  edtech: ["hr_tech", "media_content", "ai_ml", "gaming"],
  agritech: ["foodtech", "logistics", "fintech", "energy_cleantech"],
  foodtech: ["agritech", "logistics", "retail_tech", "ecommerce"],
  proptech: ["fintech", "energy_cleantech", "legaltech", "insurtech"],
  traveltech: ["fintech", "mobility", "media_content"],
  energy_cleantech: ["agritech", "manufacturing", "proptech", "mobility"],
  ai_ml: ["saas_enterprise", "healthtech", "cybersecurity", "retail_tech", "edtech"],
  saas_enterprise: ["ai_ml", "cybersecurity", "hr_tech", "fintech", "legaltech"],
  cybersecurity: ["saas_enterprise", "fintech", "ai_ml"],
  gaming: ["media_content", "edtech"],
  media_content: ["gaming", "edtech", "ecommerce", "traveltech"],
  hr_tech: ["saas_enterprise", "edtech", "fintech"],
  legaltech: ["saas_enterprise", "fintech", "proptech"],
  insurtech: ["fintech", "healthtech", "mobility"],
  manufacturing: ["logistics", "energy_cleantech", "ecommerce"],
  mobility: ["logistics", "energy_cleantech", "insurtech", "traveltech"],
  social_impact: ["edtech", "agritech", "healthtech"],
  web3: ["fintech"],
};

/** Words that signal an offer can meet a need (English and Arabic, lowercase stems). */
const NEED_KEYWORDS: Partial<Record<Need, string[]>> = {
  customers: ["customer", "client", "merchant", "user", "buyer", "shop", "store", "عميل", "عملاء", "تاجر", "تجار", "مستخدم", "متجر", "محلات"],
  distribution_partner: ["network", "distribution", "channel", "merchant", "retail", "field", "sales team", "agent", "شبكة", "توزيع", "تجار", "منافذ", "مندوب", "فريق مبيعات"],
  technical_partner: ["api", "integration", "platform", "engineering", "infrastructure", "sdk", "software", "تكامل", "منصة", "برمج", "تقني", "بنية"],
  market_entry: ["market", "license", "presence", "office", "partners in", "سوق", "ترخيص", "تواجد", "مكتب", "فروع"],
  visibility: ["audience", "media", "followers", "newsletter", "event", "جمهور", "إعلام", "متابع", "فعالي"],
  mentorship: ["advice", "mentor", "experience", "خبرة", "إرشاد", "توجيه"],
  workspace: ["office", "space", "warehouse", "kitchen", "مساحة", "مكتب", "مخزن", "مستودع", "مطبخ"],
  legal_support: ["legal", "compliance", "license", "قانون", "امتثال", "ترخيص"],
  technical_talent: ["engineers", "developers", "مهندس", "مطور"],
  commercial_talent: ["sales", "business development", "مبيعات", "تطوير أعمال"],
};

const tokens = (text: string | null | undefined) =>
  new Set(
    (text ?? "")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3),
  );

function jaccard(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter);
}

/** How much of what `needer` needs could `offerer` plausibly offer, 0..1. */
function oneWay(needer: PairCompany, offerer: PairCompany) {
  const offer = (offerer.what_we_offer ?? "").toLowerCase();
  if (!offer.trim()) return 0;
  let hits = 0;
  for (const need of needer.needs) {
    const words = NEED_KEYWORDS[need] ?? [];
    if (words.some((w) => offer.includes(w))) hits++;
  }
  const detailOverlap = jaccard(tokens(needer.needs_detail), tokens(offerer.what_we_offer));
  return Math.min(1, hits * 0.5 + detailOverlap * 2);
}

export function pairScoreParts(a: PairCompany, b: PairCompany, now = new Date()) {
  const complementarity = Math.min(1, Math.max(oneWay(a, b), oneWay(b, a)) + 0.25 * Math.min(oneWay(a, b), oneWay(b, a)));

  const sharedSector = a.sectors.some((s) => b.sectors.includes(s));
  const related = a.sectors.some((s) => (ADJACENT[s] ?? []).some((x) => b.sectors.includes(x)));
  const sharedCustomers = jaccard(tokens(a.customer_description), tokens(b.customer_description));
  const sameModel = a.business_model.some((m) => b.business_model.includes(m));
  let adjacency = (related ? 0.5 : 0) + Math.min(0.5, sharedCustomers * 2);
  if (sharedSector && sameModel) adjacency -= 0.6; // an exact sector-plus-model match is penalised, not rewarded
  else if (sharedSector) adjacency -= 0.2;
  adjacency = Math.max(-0.6, Math.min(1, adjacency));

  const stageProximity = Math.abs(bandOrdinal.stage(a.stage) - bandOrdinal.stage(b.stage)) <= 1 ? 1 : 0;
  const marketOverlap = a.target_markets.some((m) => b.target_markets.includes(m)) ? 1 : 0;
  const recent = (c: PairCompany) => now.getTime() - Date.parse(c.updated_at) < 60 * 86_400_000;
  const bothActiveRecently = recent(a) && recent(b) ? 1 : 0;

  return { complementarity, adjacency, stageProximity, marketOverlap, bothActiveRecently };
}

export function pairScore(a: PairCompany, b: PairCompany, now = new Date()) {
  const p = pairScoreParts(a, b, now);
  const score = 40 * p.complementarity + 25 * p.adjacency + 15 * p.stageProximity + 10 * p.marketOverlap + 10 * p.bothActiveRecently;
  return Math.round(Math.max(0, score) * 10) / 10;
}

export const PAIR_CANDIDATES_PER_COMPANY = 5;
export const COMPANY_MATCH_WINDOW_DAYS = 30;
