// Data access. Public directory data is read once per cache window with a
// session-less client; anything viewer-specific goes through serverClient().
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import { publicClient } from "./supabase/public";
import { isSegment } from "./segments";
import { serverClient } from "./supabase/server";
import type { CompatibilityAnswers, Opportunity, Organization, Person, PersonTerms, RoleFacet, Stage } from "./types";

const DAY = 86_400_000;

type Row = Record<string, unknown>;

interface CatalogData {
  people: Person[];
  organizations: Organization[];
  opportunities: Opportunity[];
}

// `key` only varies the cache entry: see catalog(ensure).
async function loadCatalog(key: string): Promise<CatalogData> {
  "use cache";
  void key;
  cacheTag("catalog");
  cacheLife("minutes");

  const db = publicClient();
  const [profiles, roles, orgs, members, opps] = await Promise.all([
    db.from("profiles").select("*").order("created_at"),
    db.from("role_profiles").select("*"),
    db.from("organizations").select("*").order("created_at"),
    db.from("memberships").select("*").order("position"),
    db.from("opportunities").select("*").eq("status", "published").order("published_at", { ascending: false }),
  ]);
  for (const r of [profiles, roles, orgs, members, opps]) if (r.error) throw new Error(r.error.message);

  const now = Date.now();
  const handleById = new Map<string, string>();
  const people: Person[] = (profiles.data as Row[]).map((p) => {
    handleById.set(p.id as string, p.handle as string);
    const facets = (roles.data as Row[]).filter((r) => r.profile_id === p.id);
    const seeking = facets.find((r) => (r.role === "builder" || r.role === "advisor") && r.terms_json);
    const compat = facets.find((r) => r.compatibility_json);
    return {
      handle: p.handle as string,
      name: p.full_name as string,
      headline: (p.headline as string) ?? "",
      location: (p.country as string) ?? "",
      timezone: (p.timezone as string) ?? "",
      languages: p.languages as string[],
      roles: facets.map((r) => r.role as RoleFacet),
      skills: p.skills as string[],
      archetype: (p.archetype as string) ?? "",
      sectorsOfInterest: p.sectors as string[],
      stagePreference: p.stage_preference as Stage[],
      bio: (p.bio as string) ?? "",
      portfolio: p.portfolio as Person["portfolio"],
      verification: p.verification_tier as Person["verification"],
      completedCollaborations: p.completed_collaborations as number,
      responseRate: Number(p.response_rate),
      medianReplyHours: p.median_reply_hours as number,
      terms: (seeking?.terms_json as PersonTerms) ?? undefined,
      lastActiveDaysAgo: Math.max(0, Math.floor((now - Date.parse(p.last_active_at as string)) / DAY)),
      inboundLoad: p.inbound_load as number,
      compatibility: (compat?.compatibility_json as CompatibilityAnswers) ?? undefined,
    };
  });

  const slugById = new Map<string, string>();
  const organizations: Organization[] = (orgs.data as Row[]).map((o) => {
    slugById.set(o.id as string, o.slug as string);
    const d = (o.details_json ?? {}) as Partial<Organization>;
    return {
      ...d,
      slug: o.slug as string,
      type: o.type as Organization["type"],
      name: o.name as string,
      tagline: (o.tagline as string) ?? "",
      country: o.country as string,
      city: (o.city as string) ?? "",
      sector: (o.sector as string) ?? undefined,
      stage: (o.stage as Stage) ?? undefined,
      founded: d.founded ?? new Date(o.created_at as string).getFullYear(),
      verified: o.verified as boolean,
      claimed: o.claimed as boolean,
      team: (members.data as Row[])
        .filter((m) => m.org_id === o.id && handleById.has(m.profile_id as string))
        .map((m) => ({
          handle: handleById.get(m.profile_id as string)!,
          role: m.role as string,
          ...(m.equity_pct == null ? {} : { equity: Number(m.equity_pct) }),
        })),
    };
  });

  const opportunities: Opportunity[] = (opps.data as Row[])
    .filter((o) => !o.expires_at || Date.parse(o.expires_at as string) > now)
    .map((o) => ({
      id: o.id as string,
      orgSlug: slugById.get(o.org_id as string) ?? "",
      type: o.type as Opportunity["type"],
      title: o.title as string,
      archetype: o.archetype as string,
      summary: o.summary as string,
      gatedDetail: "", // never part of the public catalog: see getGatedDetail()
      skills: o.skills as string[],
      terms: o.terms as Opportunity["terms"],
      remoteOk: o.remote_ok as boolean,
      postedDaysAgo: Math.max(0, Math.floor((now - Date.parse(o.published_at as string)) / DAY)),
      expiresInDays: Math.max(0, Math.ceil((Date.parse(o.expires_at as string) - now) / DAY)),
      applicants: o.applicant_count as number,
      questions: o.questions as string[],
    }))
    .filter((o) => o.orgSlug);

  return { people, organizations, opportunities };
}

const holds = (d: CatalogData, key: string) =>
  d.opportunities.some((o) => o.id === key) || d.organizations.some((o) => o.slug === key) || d.people.some((p) => p.handle === key);

/**
 * The public directory plus lookup helpers. Pass `ensure` (an opportunity id,
 * org slug or handle) on detail pages: if the shared cached copy predates that
 * record, a fresh copy is loaded instead of answering 404.
 */
export async function catalog(ensure?: string) {
  let data = await loadCatalog("");
  if (ensure && !holds(data, ensure)) data = await loadCatalog(ensure);
  const { people, organizations, opportunities } = data;
  const startups = organizations.filter((o) => o.type === "startup");
  return {
    people,
    organizations,
    opportunities,
    startups,
    programs: organizations.filter((o) => (o.type === "accelerator" || o.type === "incubator") && o.program),
    investors: organizations.filter((o) => (o.type === "fund" || o.type === "angel-group") && o.fund),
    getOrg: (slug: string) => organizations.find((o) => o.slug === slug),
    getPerson: (handle: string) => people.find((p) => p.handle === handle),
    getOpportunity: (id: string) => opportunities.find((o) => o.id === id),
    opportunitiesFor: (slug: string) => opportunities.filter((o) => o.orgSlug === slug),
  };
}

export type Catalog = Awaited<ReturnType<typeof catalog>>;

// Viewer ----------------------------------------------------------------------

export interface Viewer {
  userId: string;
  email: string;
  profileId: string | null;
  handle: string | null;
  name: string | null;
  /** The segment chosen at sign-up, if any. */
  segment: RoleFacet | null;
}

/** The signed-in user, or null. Reads cookies, so call it inside <Suspense>. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const db = await serverClient();
  const { data } = await db.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const { data: profile } = await db.from("profiles").select("id, handle, full_name").eq("auth_user_id", claims.sub).maybeSingle();
  return {
    userId: claims.sub,
    email: (claims.email as string) ?? "",
    profileId: profile?.id ?? null,
    handle: profile?.handle ?? null,
    name: profile?.full_name ?? null,
    segment: isSegment((claims.user_metadata as { segment?: unknown } | undefined)?.segment) ? ((claims.user_metadata as { segment: RoleFacet }).segment) : null,
  };
});

export interface IntroState {
  id: string;
  status: "pending" | "accepted" | "declined" | "expired";
  createdAt: string;
  expiresAt: string;
}

/** The viewer's latest intro request for an opportunity, and the gated detail if RLS releases it. */
export const getOpportunityAccess = cache(async (opportunityId: string) => {
  const viewer = await getViewer();
  if (!viewer?.profileId) return { viewer, request: null, gatedDetail: null, isMember: false, creditsLeft: 0 };
  const db = await serverClient();
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [req, priv, used, opp] = await Promise.all([
    db.from("intro_requests").select("id, status, created_at, expires_at").eq("from_profile", viewer.profileId).eq("opportunity_id", opportunityId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("opportunity_private").select("gated_detail").eq("opportunity_id", opportunityId).maybeSingle(),
    db.from("intro_requests").select("id", { count: "exact", head: true }).eq("from_profile", viewer.profileId).gte("created_at", monthStart.toISOString()).in("status", ["pending", "accepted"]),
    db.from("opportunities").select("org_id").eq("id", opportunityId).maybeSingle(),
  ]);
  let isMember = false;
  if (opp.data) {
    const m = await db.from("memberships").select("profile_id").eq("org_id", opp.data.org_id).eq("profile_id", viewer.profileId).maybeSingle();
    isMember = !!m.data;
  }
  return {
    viewer,
    request: req.data ? ({ id: req.data.id, status: req.data.status, createdAt: req.data.created_at, expiresAt: req.data.expires_at } as IntroState) : null,
    gatedDetail: (priv.data?.gated_detail as string) ?? null,
    isMember,
    creditsLeft: Math.max(0, 5 - (used.count ?? 0)),
  };
});

// Inbox -----------------------------------------------------------------------

export interface IntroRow {
  id: string;
  status: IntroState["status"];
  message: string;
  answers: string[];
  createdAt: string;
  expiresAt: string;
  daysLeft: number;
  opportunityId: string | null;
  other: { id: string; handle: string; name: string; headline: string };
}

export interface ConversationRow {
  id: string;
  opportunityId: string | null;
  other: IntroRow["other"];
  messages: { id: number; mine: boolean; body: string; createdAt: string }[];
}

/** Intro requests and conversations for the signed-in profile (RLS scopes every query). */
export const getInbox = cache(async () => {
  const viewer = await getViewer();
  if (!viewer?.profileId) return null;
  const me = viewer.profileId;
  const db = await serverClient();
  const [reqs, convs] = await Promise.all([
    db.from("intro_requests").select("*").order("created_at", { ascending: false }).limit(100),
    db.from("conversations").select("id, intro_request_id, created_at").order("created_at", { ascending: false }),
  ]);
  const requests = (reqs.data ?? []) as Row[];
  const otherIds = [...new Set(requests.map((r) => (r.from_profile === me ? r.to_profile : r.from_profile) as string))];
  const { data: profs } = otherIds.length
    ? await db.from("profiles").select("id, handle, full_name, headline").in("id", otherIds)
    : { data: [] as Row[] };
  const byId = new Map((profs ?? []).map((p) => [p.id as string, { id: p.id as string, handle: p.handle as string, name: p.full_name as string, headline: (p.headline as string) ?? "" }]));
  const unknown = { id: "", handle: "", name: "Former member", headline: "" };

  const toRow = (r: Row): IntroRow => ({
    id: r.id as string,
    status: r.status as IntroRow["status"],
    message: r.message as string,
    answers: (r.answers as string[]) ?? [],
    createdAt: r.created_at as string,
    expiresAt: r.expires_at as string,
    daysLeft: Math.max(0, Math.ceil((Date.parse(r.expires_at as string) - Date.now()) / DAY)),
    opportunityId: (r.opportunity_id as string) ?? null,
    other: byId.get((r.from_profile === me ? r.to_profile : r.from_profile) as string) ?? unknown,
  });
  const incoming = requests.filter((r) => r.to_profile === me).map(toRow);
  const outgoing = requests.filter((r) => r.from_profile === me).map(toRow);

  const convRows = (convs.data ?? []) as Row[];
  const ids = convRows.map((c) => c.id as string);
  const { data: msgs } = ids.length
    ? await db.from("messages").select("id, conversation_id, sender_id, body, created_at").in("conversation_id", ids).order("created_at")
    : { data: [] as Row[] };
  const reqById = new Map(requests.map((r) => [r.id as string, toRow(r)]));
  const conversations: ConversationRow[] = convRows.map((c) => {
    const r = reqById.get(c.intro_request_id as string);
    return {
      id: c.id as string,
      opportunityId: r?.opportunityId ?? null,
      other: r?.other ?? unknown,
      messages: (msgs ?? [])
        .filter((m) => m.conversation_id === c.id)
        .map((m) => ({ id: m.id as number, mine: m.sender_id === me, body: m.body as string, createdAt: m.created_at as string })),
    };
  });
  return { viewer, incoming, outgoing, conversations };
});
