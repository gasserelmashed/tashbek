import type { FeedPost } from "./social";
import type { Opportunity } from "./types";

export type FeedItem = { type: "post"; at: string; post: FeedPost } | { type: "opportunity"; at: string; opp: Opportunity };

/**
 * Opportunities are part of the network: each open opportunity shows in the main feed at the moment
 * it was published, between the posts around it. Only in the "all" view, only when no other kind is
 * filtered, matching the search when there is one, and never twice (an accelerator's opportunity
 * post already shows it). Pages follow the posts: a page holds the opportunities published between
 * its newest and oldest post; the last page also holds everything older.
 */
export function mixFeed(posts: FeedPost[], opps: Opportunity[], opts: {
  scope: string; kind: string | null; q: string | null; before: string | null; fullPage: boolean;
}): FeedItem[] {
  const items: FeedItem[] = posts.map((post) => ({ type: "post", at: post.created_at, post }));
  if (opts.scope !== "all" || (opts.kind && opts.kind !== "opportunity")) return items;
  const shown = new Set(posts.map((p) => p.opportunity_id).filter(Boolean));
  const upper = opts.before ? Date.parse(opts.before) : Infinity;
  const lower = opts.fullPage && posts.length ? Date.parse(posts[posts.length - 1].created_at) : -Infinity;
  const q = opts.q?.toLowerCase() ?? null;
  for (const o of opps) {
    if (shown.has(o.id)) continue;
    const at = o.published_at ?? o.created_at;
    const time = Date.parse(at);
    if (!(time < upper && time > lower)) continue;
    if (q && ![o.title_ar, o.title_en, o.organizer_name].some((s) => s?.toLowerCase().includes(q))) continue;
    items.push({ type: "opportunity", at, opp: o });
  }
  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
