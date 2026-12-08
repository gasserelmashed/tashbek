// Stage 1 matching: reciprocal rules (PRD: Matching and recommendations).
//
// - Hard filters eliminate, never down-rank.
// - Soft scoring is computed separately for each side's view of the other.
// - Final score = harmonic mean of both sides, so a match one side loves and the
//   other is indifferent to ranks below two mutual sevens.
// - Every suggestion carries plain-language reasons.
// - No demographic attributes or proxies (university, name, photo) are used.
import { ARCHETYPE, SKILL, SECTOR, STAGE, label } from "./taxonomy";
import type { Opportunity, Organization, Person } from "./types";

export interface MatchResult {
  person: Person;
  opportunity: Opportunity;
  org: Organization;
  score: number; // 0–100
  builderSide: number; // 0–1, how well the opportunity fits the builder
  founderSide: number; // 0–1, how well the builder fits the opportunity
  reasons: string[];
}

export interface FilterOutcome {
  passed: boolean;
  failed: string[];
}

const WEIGHTS = {
  skill: 0.35,
  archetype: 0.15,
  sector: 0.15,
  commitment: 0.1,
  trust: 0.15,
  active: 0.1,
} as const;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function hardFilters(person: Person, opp: Opportunity, org: Organization): FilterOutcome {
  const failed: string[] = [];
  const t = person.terms;
  if (!t) return { passed: false, failed: ["No terms block — the builder has not declared availability"] };

  // Equity range overlap (program intakes are founder-facing, skip for builders).
  if (opp.type === "program") failed.push("Program intakes are matched to startups, not builders");
  const overlaps = t.equityMin <= opp.terms.equityMax && opp.terms.equityMin <= t.equityMax;
  if (!overlaps) failed.push("Equity ranges do not overlap");

  // Availability: builder must cover at least 60% of the hours asked.
  if (t.hoursPerWeek < opp.terms.hoursPerWeek * 0.6) failed.push("Not enough hours available");

  // Geography / time zone.
  if (!opp.remoteOk && person.location !== org.country) failed.push("Different country and the role is not remote");

  // Stage preference.
  if (org.stage && person.stagePreference.length && !person.stagePreference.includes(org.stage))
    failed.push("Stage is outside the builder's preference");

  // Cash requirement.
  if (t.needsCash && !opp.terms.cashComponent) failed.push("Builder needs cash; the role offers none");

  return { passed: failed.length === 0, failed };
}

function complementarity(person: Person, opp: Opportunity, founders: Person[]): number {
  // How many of the skills the role asks for does the builder bring?
  const asked = opp.skills.length ? opp.skills : [];
  const coverage = asked.length ? asked.filter((s) => person.skills.includes(s)).length / asked.length : 0.5;

  // Complementarity, not similarity: penalise overlap with the existing team's side.
  const teamSides = new Set(founders.flatMap((f) => f.skills.map((s) => SKILL[s]?.side)));
  const builderSides = new Set(person.skills.map((s) => SKILL[s]?.side));
  const novel = [...builderSides].filter((s) => s && !teamSides.has(s)).length;
  const complement = teamSides.size ? clamp01(novel / Math.max(1, builderSides.size)) : 0.5;

  const isCofounder = opp.type === "co-founder";
  // Co-founder matching weights complementarity far more heavily (PRD journey 3).
  return isCofounder ? 0.45 * coverage + 0.55 * complement : 0.8 * coverage + 0.2 * complement;
}

function trust(person: Person): number {
  return clamp01(person.verification / 4 * 0.7 + Math.min(person.completedCollaborations, 5) / 5 * 0.3);
}

function activity(person: Person): number {
  // Decays with time since last login (half-life ~7 days).
  return Math.pow(0.5, person.lastActiveDaysAgo / 7);
}

function loadPenalty(person: Person): number {
  // Spread attention: profiles already receiving heavy inbound are damped.
  return person.inboundLoad > 6 ? 0.85 : person.inboundLoad > 3 ? 0.93 : 1;
}

export function scorePair(person: Person, opp: Opportunity, org: Organization, founders: Person[]): MatchResult | null {
  const filter = hardFilters(person, opp, org);
  if (!filter.passed) return null;
  const t = person.terms!;
  const reasons: string[] = [];

  // Founder's view of the builder.
  const fSkill = complementarity(person, opp, founders);
  const fArch = person.archetype === opp.archetype ? 1 : ARCHETYPE[person.archetype]?.side === ARCHETYPE[opp.archetype]?.side ? 0.5 : 0;
  const fTrust = trust(person);
  const fActive = activity(person);
  const founderSide =
    clamp01(
      (WEIGHTS.skill * fSkill + WEIGHTS.archetype * fArch + WEIGHTS.trust * fTrust + WEIGHTS.active * fActive) /
        (WEIGHTS.skill + WEIGHTS.archetype + WEIGHTS.trust + WEIGHTS.active),
    ) * loadPenalty(person);

  // Builder's view of the opportunity.
  const bSector = org.sector && person.sectorsOfInterest.includes(org.sector) ? 1 : 0.3;
  const bCommit = t.commitment === opp.terms.commitment ? 1 : 0.5;
  const bComp = t.compensation.includes(opp.terms.compensation) ? 1 : 0.4;
  const bTrust = org.verified ? 1 : 0.5;
  const builderSide = clamp01(
    (WEIGHTS.sector * bSector + WEIGHTS.commitment * bCommit + 0.2 * bComp + WEIGHTS.trust * bTrust) /
      (WEIGHTS.sector + WEIGHTS.commitment + 0.2 + WEIGHTS.trust),
  );

  const harmonic = founderSide + builderSide === 0 ? 0 : (2 * founderSide * builderSide) / (founderSide + builderSide);

  // Explainable reasons, most specific first.
  if (person.archetype === opp.archetype) reasons.push(`They want a ${label(ARCHETYPE, opp.archetype).toLowerCase()} role, and this is one`);
  const shared = opp.skills.filter((s) => person.skills.includes(s));
  if (shared.length) reasons.push(`Brings ${shared.map((s) => label(SKILL, s).toLowerCase()).join(", ")}`);
  const lo = Math.max(t.equityMin, opp.terms.equityMin);
  const hi = Math.min(t.equityMax, opp.terms.equityMax);
  reasons.push(`Equity ranges overlap at ${fmtPct(lo)}–${fmtPct(hi)}`);
  if (t.commitment === opp.terms.commitment) reasons.push(`Both want ${opp.terms.commitment}`);
  if (org.sector && person.sectorsOfInterest.includes(org.sector)) reasons.push(`Interested in ${label(SECTOR, org.sector).toLowerCase()}`);
  if (org.stage) reasons.push(`Open to ${label(STAGE, org.stage).toLowerCase()}-stage companies`);
  if (person.verification >= 2) reasons.push("Verified history");

  return {
    person,
    opportunity: opp,
    org,
    score: Math.round(harmonic * 100),
    builderSide,
    founderSide,
    reasons: reasons.slice(0, 4),
  };
}

export function fmtPct(n: number) {
  return `${Number.isInteger(n) ? n : n.toFixed(n < 1 ? 2 : 1).replace(/0+$/, "").replace(/\.$/, "")}%`;
}

/** Suggestions for a builder: opportunities ranked by reciprocal score. */
export function matchesForBuilder(
  person: Person,
  opps: Opportunity[],
  orgs: Organization[],
  allPeople: Person[],
): MatchResult[] {
  return opps
    .map((o) => {
      const org = orgs.find((x) => x.slug === o.orgSlug);
      if (!org) return null;
      const founders = org.team.map((m) => allPeople.find((p) => p.handle === m.handle)).filter(Boolean) as Person[];
      return scorePair(person, o, org, founders);
    })
    .filter((m): m is MatchResult => m !== null)
    .sort((a, b) => b.score - a.score);
}

/** Suggestions for an opportunity: builders ranked by reciprocal score. */
export function candidatesForOpportunity(
  opp: Opportunity,
  orgs: Organization[],
  allPeople: Person[],
): MatchResult[] {
  const org = orgs.find((x) => x.slug === opp.orgSlug);
  if (!org) return [];
  const founders = org.team.map((m) => allPeople.find((p) => p.handle === m.handle)).filter(Boolean) as Person[];
  const teamHandles = new Set(org.team.map((m) => m.handle));
  return allPeople
    .filter((p) => !teamHandles.has(p.handle))
    .map((p) => scorePair(p, opp, org, founders))
    .filter((m): m is MatchResult => m !== null)
    .sort((a, b) => b.score - a.score);
}

/** Compatibility report: divergences are highlighted, never scored (PRD journey 3). */
export function compatibilityReport(a: Person, b: Person) {
  const ca = a.compatibility;
  const cb = b.compatibility;
  if (!ca || !cb) return null;
  return [
    { label: "Hours per week", a: `${ca.hoursPerWeek}`, b: `${cb.hoursPerWeek}`, diverges: Math.abs(ca.hoursPerWeek - cb.hoursPerWeek) > 10 },
    { label: "Personal runway", a: `${ca.runwayMonths} months`, b: `${cb.runwayMonths} months`, diverges: Math.abs(ca.runwayMonths - cb.runwayMonths) > 6 },
    { label: "Risk tolerance (1–5)", a: `${ca.riskTolerance}`, b: `${cb.riskTolerance}`, diverges: Math.abs(ca.riskTolerance - cb.riskTolerance) > 1 },
    { label: "Decision rights", a: ca.decisionStyle.replace("-", " "), b: cb.decisionStyle.replace("-", " "), diverges: ca.decisionStyle !== cb.decisionStyle },
    { label: "Exit horizon", a: `${ca.exitHorizonYears} years`, b: `${cb.exitHorizonYears} years`, diverges: Math.abs(ca.exitHorizonYears - cb.exitHorizonYears) > 2 },
  ];
}
