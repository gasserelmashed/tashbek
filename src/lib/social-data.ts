import "server-only";
import { serverClient } from "./supabase/server";
import { getOpenOpportunities, getSectors, oppTitle } from "./data";
import type { Locale } from "./i18n";
import type { Community, FeedPost, Identity, PostKind, Scope, Suggestion } from "./social";
import { POST_KINDS_BY_ACTOR } from "./social";

// Reads for the social pages. Everything goes through the database functions of migration 0019,
// which decide what this viewer may see.

export type FeedQuery = {
  scope?: Scope; sector?: string | null; kind?: PostKind | null; company?: string | null; org?: string | null;
  person?: string | null; q?: string | null; before?: string | null; limit?: number; post?: string | null;
};

export async function getFeed(q: FeedQuery): Promise<FeedPost[]> {
  const supabase = await serverClient();
  const { data, error } = await supabase.rpc("social_feed", {
    p_scope: q.scope ?? "all", p_sector: q.sector ?? null, p_kind: q.kind ?? null, p_company: q.company ?? null,
    p_org: q.org ?? null, p_person: q.person ?? null, p_q: q.q ?? null, p_before: q.before ?? null,
    p_limit: q.limit ?? 20, p_post: q.post ?? null,
  });
  if (error) return [];
  const posts = (data ?? []) as FeedPost[];
  // The guided answers live in posts.details (0020). Read them for the posts the reader may see;
  // before 0020 is in the database this read fails and posts show without them.
  if (posts.length) {
    const { data: rows, error: dErr } = await supabase.from("posts").select("id,details").in("id", posts.map((p) => p.id)).not("details", "is", null);
    if (!dErr && rows) {
      const byId = new Map((rows as { id: string; details: FeedPost["details"] }[]).map((r) => [r.id, r.details]));
      for (const p of posts) p.details = byId.get(p.id) ?? null;
    }
  }
  return posts;
}

export async function getIdentities(): Promise<Identity[]> {
  const supabase = await serverClient();
  const [{ data }, { data: rules }] = await Promise.all([supabase.rpc("my_social_identities"), supabase.rpc("my_posting_rules")]);
  type Rule = { actor_kind: string; company_id: string | null; organization_id: string | null; kinds: PostKind[]; sectors: string[] | null; review_first: boolean };
  const key = (r: { actor_kind: string; company_id: string | null; organization_id: string | null }) => `${r.actor_kind}:${r.company_id ?? ""}:${r.organization_id ?? ""}`;
  const byKey = new Map(((rules ?? []) as Rule[]).map((r) => [key(r), r]));
  return ((data ?? []) as Identity[]).map((i) => {
    const r = byKey.get(key(i));
    return { ...i, kinds: r?.kinds ?? [...POST_KINDS_BY_ACTOR[i.actor_kind]], sectors: r ? r.sectors : undefined, review_first: r?.review_first ?? false };
  });
}

export async function getCommunities(): Promise<Community[]> {
  const supabase = await serverClient();
  const { data } = await supabase.rpc("communities");
  return (data ?? []) as Community[];
}

export async function getSuggestions(limit = 5): Promise<Suggestion[]> {
  const supabase = await serverClient();
  const { data } = await supabase.rpc("suggested_follows", { p_limit: limit });
  return (data ?? []) as Suggestion[];
}

export async function getStats(kind: "company" | "organization" | "person" | "sector", id: string) {
  const supabase = await serverClient();
  const { data } = await supabase.rpc("social_stats", { p_kind: kind, p_id: id });
  const row = ((data ?? []) as { followers: number; posts: number; following: boolean }[])[0];
  return row ?? { followers: 0, posts: 0, following: false };
}

/** Everything the composer needs: who the viewer can speak as, their open roles, open opportunities, sectors. */
export async function composerData(locale: Locale, identities: Identity[]) {
  const supabase = await serverClient();
  const companyIds = identities.filter((i) => i.actor_kind === "company" && i.company_id).map((i) => i.company_id!);
  const [{ data: roleRows }, opps, sectors] = await Promise.all([
    companyIds.length
      ? supabase.from("equity_roles").select("id,title,company_id").in("company_id", companyIds).eq("status", "open").is("hidden_at", null)
      : Promise.resolve({ data: [] as { id: string; title: string; company_id: string }[] }),
    getOpenOpportunities(),
    getSectors(),
  ]);
  const roles: Record<string, { value: string; label: string }[]> = {};
  for (const r of (roleRows ?? []) as { id: string; title: string; company_id: string }[]) {
    (roles[r.company_id] ??= []).push({ value: r.id, label: r.title });
  }
  return {
    roles,
    opportunities: opps.slice(0, 60).map((o) => ({ value: o.id, label: oppTitle(o, locale) })),
    sectors: sectors.map((s) => ({ value: s.slug, label: locale === "ar" ? s.name_ar : s.name_en })),
  };
}
