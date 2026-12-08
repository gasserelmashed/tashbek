// Free, unauthenticated agreement outlines (PRD: standard-setting, top of funnel).
// These are structured outlines, not legal documents. Final drafting needs counsel per jurisdiction.
export interface Template {
  slug: string;
  title: string;
  summary: string;
  typicalTerms: string;
  clauses: { heading: string; plain: string }[];
}

export const templates: Template[] = [
  {
    slug: "contributor-equity-agreement",
    title: "Equity contributor agreement",
    summary: "For someone building a defined piece of the product or business in exchange for a vesting stake.",
    typicalTerms: "0.25%–5%, 12–36 month vesting, 1–6 month cliff",
    clauses: [
      { heading: "Parties and relationship", plain: "Names the company and the contributor, and states they are independent parties contracting directly — not employer and employee." },
      { heading: "Scope and milestones", plain: "What will be delivered, by when, and how each milestone is confirmed by the company." },
      { heading: "Equity grant", plain: "The stake offered, the class of shares or options, and how it will be issued under local company law." },
      { heading: "Vesting and cliff", plain: "How the stake is earned over time or against milestones, and the minimum period before any of it vests." },
      { heading: "Intellectual property", plain: "Work product created under the agreement is assigned to the company once delivered." },
      { heading: "Confidentiality", plain: "What each side must keep private, during and after the collaboration." },
      { heading: "Departure and forfeiture", plain: "What happens to unvested equity if either side ends the collaboration, and any buyback right on vested equity." },
      { heading: "Disputes", plain: "A documented path: direct discussion, then mediation, then the chosen forum." },
    ],
  },
  {
    slug: "advisor-agreement",
    title: "Advisor agreement",
    summary: "A few hours a month of advice for a small, vesting stake. The lowest-commitment way for a senior person to join a startup.",
    typicalTerms: "0.1%–1%, 24 month vesting, 3 month cliff",
    clauses: [
      { heading: "Services", plain: "Expected hours per month, areas of advice, and availability for introductions." },
      { heading: "Equity grant and vesting", plain: "Stake offered, monthly vesting, and the cliff." },
      { heading: "No authority to bind", plain: "The advisor cannot sign or commit on the company's behalf." },
      { heading: "Confidentiality and IP", plain: "Confidential information stays confidential; ideas the advisor contributes to the company belong to it." },
      { heading: "Term and termination", plain: "Either side can end the arrangement with notice; unvested equity lapses." },
    ],
  },
  {
    slug: "co-founder-agreement",
    title: "Co-founder agreement",
    summary: "Ownership, roles, decision rights and what happens if someone leaves — agreed in week one rather than month nine.",
    typicalTerms: "Split agreed between founders, 48 month vesting, 12 month cliff",
    clauses: [
      { heading: "Ownership split", plain: "Each founder's stake and the reasoning behind it, written down." },
      { heading: "Roles and decision rights", plain: "Who owns which decisions, and how deadlocks are broken." },
      { heading: "Commitment", plain: "Hours, exclusivity, and the date each founder goes full-time." },
      { heading: "Vesting, cliff and acceleration", plain: "Founder shares vest too, so a departure early on does not leave dead equity." },
      { heading: "Leaving the company", plain: "Good and bad leaver definitions, forfeiture of unvested shares, and buyback of vested ones." },
      { heading: "IP assignment", plain: "Everything built for the company before and after incorporation belongs to the company." },
      { heading: "Disputes", plain: "How disagreements are escalated before they become legal." },
    ],
  },
];

export const getTemplate = (slug: string) => templates.find((t) => t.slug === slug);
