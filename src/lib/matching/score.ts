// Stage 2: rule score, 0 to 100. Cheap arithmetic over the survivors of the hard filters;
// it only ranks who is worth an AI call.
//
//   30 * need_benefit_overlap   company needs vs opportunity benefits (most important term)
// + 20 * sector_fit             company's own sector label is listed (narrow list scores higher);
//                               a label mismatch scores 0 here but is not excluded: the AI decides
// + 15 * stage_precision
// + 15 * country_precision      company country explicitly listed, not just unrestricted
// + 10 * market_overlap         target_markets vs location_country
// + 10 * urgency                closer deadline scores higher, floor at 14 days out

import type { Company, Opportunity } from "../types";
import type { BenefitType, Need, OpportunityType } from "../taxonomy";
import { daysBetween } from "./filters";

/** Which opportunity benefits (or opportunity types) answer which company need. */
export const NEED_TO_BENEFIT: Partial<Record<Need, { benefits: BenefitType[]; types?: OpportunityType[] }>> = {
  funding: { benefits: ["cash_grant", "equity_investment"] },
  mentorship: { benefits: ["mentorship", "training"] },
  customers: { benefits: ["market_access"], types: ["expo", "conference"] },
  market_entry: { benefits: ["market_access"], types: ["expo", "conference"] },
  visibility: { benefits: ["visibility"], types: ["expo", "conference", "competition"] },
  workspace: { benefits: ["workspace", "in_kind"] },
  // technical_talent, commercial_talent, co_founder: no direct mapping, contribute nothing.
};

export type ScoreOpportunity = Pick<
  Opportunity,
  "type" | "benefit_types" | "eligible_sectors" | "eligible_stages" | "eligible_countries" | "location_country" | "deadline"
>;
export type ScoreCompany = Pick<Company, "needs" | "target_markets" | "country" | "sectors">;

export function metNeeds(opp: Pick<Opportunity, "type" | "benefit_types">, needs: readonly Need[]): Need[] {
  return needs.filter((need) => {
    const map = NEED_TO_BENEFIT[need];
    if (!map) return false;
    return map.benefits.some((b) => opp.benefit_types.includes(b)) || (map.types ?? []).includes(opp.type);
  });
}

/** 1 for a narrow list, falling as the list widens; 0.3 when the dimension is unrestricted. */
function precision(list: readonly string[] | null, narrow: number, wide: number) {
  if (list === null) return 0.3;
  if (list.length <= narrow) return 1;
  if (list.length <= wide) return 0.8;
  return 0.6;
}

export function ruleScoreParts(opp: ScoreOpportunity, c: ScoreCompany, today: string) {
  const met = metNeeds(opp, c.needs).length;
  const needBenefit = met >= 2 ? 1 : met === 1 ? 0.6 : 0;
  const sector =
    opp.eligible_sectors === null ? 0.3 : opp.eligible_sectors.some((x) => c.sectors.includes(x)) ? precision(opp.eligible_sectors, 2, 5) : 0;
  const stage = precision(opp.eligible_stages, 2, 3);
  const country = opp.eligible_countries === null ? 0.3 : opp.eligible_countries.length <= 3 ? 1 : 0.8;
  const market =
    opp.location_country === null
      ? 0.5
      : c.target_markets.includes(opp.location_country) || c.country === opp.location_country
        ? 1
        : 0;
  const days = Math.max(14, daysBetween(today, opp.deadline));
  const urgency = Math.max(0, 1 - (days - 14) / 76);
  return { needBenefit, sector, stage, country, market, urgency };
}

export function ruleScore(opp: ScoreOpportunity, c: ScoreCompany, today: string) {
  const p = ruleScoreParts(opp, c, today);
  const score = 30 * p.needBenefit + 20 * p.sector + 15 * p.stage + 15 * p.country + 10 * p.market + 10 * p.urgency;
  return Math.round(score * 10) / 10;
}

export const AI_CANDIDATES_PER_OPPORTUNITY = 40;
export const AI_CANDIDATES_PER_COMPANY = 10;

/** Sort descending by score and keep the top n; returns the cutoff score for the inspector. */
export function topByScore<T extends { rule_score: number }>(items: T[], n: number) {
  const sorted = [...items].sort((a, b) => b.rule_score - a.rule_score);
  const kept = sorted.slice(0, n);
  return { kept, cutoff: kept.length ? kept[kept.length - 1].rule_score : null, dropped: sorted.length - kept.length };
}
