// The audiences Tashbek serves. Sign-up, onboarding and the landing page all
// read from here so each segment gets its own promise, steps and next page.
import type { RoleFacet } from "./types";

export interface Segment {
  id: RoleFacet;
  /** Short name on cards and tabs. */
  name: string;
  /** Name with its article, for "Join as …". */
  asName: string;
  /** "I'm…" line on the chooser card. */
  prompt: string;
  /** One-line promise under the prompt. */
  blurb: string;
  /** Headline and lead on the sign-up page once chosen. */
  headline: string;
  lead: string;
  /** What this segment gets, shown beside the sign-up form. */
  gets: string[];
  /** Status in V1: the PRD services founders and builders; others are lighter. */
  availability?: string;
  /** Where to land after onboarding. */
  next: string;
  /** Whether onboarding asks for personal terms (hours, equity, cash). */
  needsTerms: boolean;
}

export const SEGMENTS: Segment[] = [
  {
    id: "founder",
    name: "Founder",
    asName: "a founder",
    prompt: "I'm building a startup",
    blurb: "Find a co-founder, contributors and advisors who'll work for equity.",
    headline: "Find the people to build it with",
    lead: "Post roles with clear terms, and talk only to people who already agree with them.",
    gets: [
      "Post co-founder, contributor, revenue-share and advisor roles",
      "Keep sensitive detail private until you accept a request",
      "Matched builders, with the reasons they fit",
      "Free until you're funded — no per-deal fees",
    ],
    next: "/opportunities/new",
    needsTerms: false,
  },
  {
    id: "builder",
    name: "Builder",
    asName: "a builder",
    prompt: "I want to join a startup",
    blurb: "Engineers, designers, operators: join for equity, revenue share or a co-founder seat.",
    headline: "Join a startup on terms you already agree with",
    lead: "Set your hours, equity range and cash need once. We only show you roles that fit.",
    gets: [
      "Every role shows equity, vesting, cash and hours up front",
      "Matches ranked both ways, with the reasons",
      "5 free intro requests a month; unanswered ones come back",
      "Never pay to apply",
    ],
    next: "/matches",
    needsTerms: true,
  },
  {
    id: "advisor",
    name: "Advisor",
    asName: "an advisor",
    prompt: "I advise or mentor",
    blurb: "A few hours a month for a small, vesting stake.",
    headline: "Advise startups that need what you know",
    lead: "Say how many hours you can give and what you expect in return; founders come with terms already set.",
    gets: [
      "Advisor roles with equity and vesting stated up front",
      "A standard advisor agreement outline to start from",
      "Your track record builds from confirmed collaborations",
    ],
    next: "/matches",
    needsTerms: true,
  },
  {
    id: "investor",
    name: "Investor",
    asName: "an investor",
    prompt: "I invest",
    blurb: "Follow verified early-stage startups in Egypt and the Gulf.",
    headline: "Follow startups before everyone else does",
    lead: "See verified startups, their traction and who they're hiring, as it happens.",
    gets: [
      "A directory of verified early-stage startups",
      "Follow startups and see their milestones",
      "Claim your fund or angel group's profile",
    ],
    availability: "Investor tools are a directory for now: no round details, offers or commitments on the platform.",
    next: "/startups",
    needsTerms: false,
  },
  {
    id: "program_staff",
    name: "Program",
    asName: "a program team",
    prompt: "I run an accelerator or incubator",
    blurb: "Run intake on verified, structured profiles instead of free text.",
    headline: "Run your intake on structured, verified profiles",
    lead: "Applications pre-fill from founders' profiles, with rubrics, reviewer conflict flags and cohort reporting.",
    gets: [
      "Applications that pre-fill from startup profiles",
      "Scoring rubrics and reviewer conflict flags",
      "Claim your program's profile",
    ],
    availability: "Program consoles open with design partners first — we'll contact you to set yours up.",
    next: "/for-programs",
    needsTerms: false,
  },
];

export const SEGMENT = Object.fromEntries(SEGMENTS.map((s) => [s.id, s])) as Record<RoleFacet, Segment>;

export const isSegment = (v: unknown): v is RoleFacet => typeof v === "string" && v in SEGMENT;
