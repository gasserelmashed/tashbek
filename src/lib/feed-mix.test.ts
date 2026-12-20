import { describe, expect, it } from "vitest";
import { mixFeed } from "./feed-mix";
import type { FeedPost } from "./social";
import type { Opportunity } from "./types";

const post = (id: string, at: string, opportunity_id: string | null = null) => ({ id, created_at: at, opportunity_id }) as FeedPost;
const opp = (id: string, at: string, title = "Fintech challenge") => ({ id, published_at: at, created_at: at, title_ar: title, title_en: title, organizer_name: "Org" }) as Opportunity;
const base = { scope: "all", kind: null, q: null, before: null, fullPage: false };
const order = (items: ReturnType<typeof mixFeed>) => items.map((i) => (i.type === "post" ? i.post.id : `o:${i.opp.id}`));

describe("opportunities in the feed", () => {
  const posts = [post("p3", "2026-12-19T12:00:00Z"), post("p2", "2026-12-18T12:00:00Z"), post("p1", "2026-12-17T12:00:00Z")];
  const opps = [opp("a", "2026-12-18T18:00:00Z"), opp("b", "2026-12-16T00:00:00Z")];

  it("each opportunity sits where it was published", () => {
    expect(order(mixFeed(posts, opps, base))).toEqual(["p3", "o:a", "p2", "p1", "o:b"]);
  });
  it("a full page only holds opportunities newer than its last post (older ones come with the next page)", () => {
    expect(order(mixFeed(posts, opps, { ...base, fullPage: true }))).toEqual(["p3", "o:a", "p2", "p1"]);
    expect(order(mixFeed([], opps, { ...base, before: "2026-12-17T12:00:00Z" }))).toEqual(["o:b"]);
  });
  it("not in the following or top views, nor when another kind is filtered", () => {
    expect(order(mixFeed(posts, opps, { ...base, scope: "following" }))).toEqual(["p3", "p2", "p1"]);
    expect(order(mixFeed(posts, opps, { ...base, kind: "hiring" }))).toEqual(["p3", "p2", "p1"]);
    expect(order(mixFeed(posts, opps, { ...base, kind: "opportunity" }))).toContain("o:a");
  });
  it("never twice: an accelerator's post about it already shows it", () => {
    expect(order(mixFeed([post("p9", "2026-12-19T00:00:00Z", "a")], opps, base))).toEqual(["p9", "o:b"]);
  });
  it("follows the search", () => {
    expect(order(mixFeed([], [opp("a", "2026-12-18T00:00:00Z", "Health grant"), opp("b", "2026-12-17T00:00:00Z")], { ...base, q: "health" }))).toEqual(["o:a"]);
  });
  it("an empty network still shows the open opportunities", () => {
    expect(order(mixFeed([], opps, base))).toEqual(["o:a", "o:b"]);
  });
});
