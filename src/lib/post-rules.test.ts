import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The composer offers POST_KINDS_BY_ACTOR; the database enforces private.post_kinds_for (0020).
// If one changes without the other, posts fail with a confusing error, so keep them equal.
// lib/social reads the Supabase env at import; any value will do for these pure checks.
process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://placeholder.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||= "sb_publishable_placeholder";
const { POST_KINDS, POST_KINDS_BY_ACTOR } = await import("./social");

const sql = readFileSync(join(process.cwd(), "supabase/migrations/0020_post_governance.sql"), "utf8");
const fn = sql.slice(sql.indexOf("function private.post_kinds_for"), sql.indexOf("$$;", sql.indexOf("function private.post_kinds_for")));

function sqlKinds(actor: string): string[] {
  const m = fn.match(new RegExp(`when '${actor}' then array\\[([^\\]]*)\\]`));
  if (!m) throw new Error(`no rule for ${actor}`);
  return [...m[1].matchAll(/'([a-z]+)'/g)].map((x) => x[1]);
}

describe("posting rules per account type", () => {
  for (const actor of Object.keys(POST_KINDS_BY_ACTOR) as (keyof typeof POST_KINDS_BY_ACTOR)[]) {
    it(`${actor}: app and database allow the same kinds`, () => {
      expect([...POST_KINDS_BY_ACTOR[actor]].sort()).toEqual(sqlKinds(actor).sort());
    });
  }
  it("only real kinds, and the team may post every kind", () => {
    for (const kinds of Object.values(POST_KINDS_BY_ACTOR)) for (const k of kinds) expect(POST_KINDS).toContain(k);
    expect([...POST_KINDS_BY_ACTOR.team].sort()).toEqual([...POST_KINDS].sort());
  });
  it("only startups (and the team) post startup news", () => {
    for (const actor of ["organization", "investor", "talent"] as const) {
      for (const k of ["launch", "milestone", "hiring", "fundraising"] as const) expect(POST_KINDS_BY_ACTOR[actor]).not.toContain(k);
    }
  });
  it("only accelerators (and the team) post opportunities", () => {
    for (const actor of ["company", "investor", "talent"] as const) expect(POST_KINDS_BY_ACTOR[actor]).not.toContain("opportunity");
  });
});
