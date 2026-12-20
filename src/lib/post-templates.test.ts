import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEMPLATES, cleanDetails, templateFor } from "./post-templates";

process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://placeholder.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||= "sb_publishable_placeholder";
const { POST_KINDS_BY_ACTOR } = await import("./social");

const messages = {
  ar: JSON.parse(readFileSync(join(process.cwd(), "messages/ar.json"), "utf8")).social,
  en: JSON.parse(readFileSync(join(process.cwd(), "messages/en.json"), "utf8")).social,
};
const get = (o: unknown, path: string) => path.split(".").reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), o);

describe("guided post templates", () => {
  for (const [actor, kinds] of Object.entries(TEMPLATES)) {
    for (const [kind, tpl] of Object.entries(kinds)) {
      it(`${actor}/${kind}: allowed for that account, and every label exists in Arabic and English`, () => {
        expect(POST_KINDS_BY_ACTOR[actor as keyof typeof POST_KINDS_BY_ACTOR]).toContain(kind);
        for (const lang of ["ar", "en"] as const) {
          const m = messages[lang];
          for (let i = 1; i <= tpl!.points; i++) expect(typeof get(m, `templates.${actor}.${kind}.p${i}`), `${lang} p${i}`).toBe("string");
          expect(typeof get(m, `templates.${actor}.${kind}.placeholder`)).toBe("string");
          for (const f of tpl!.fields) {
            expect(typeof get(m, `fields.${f.key}.label`), `${lang} ${f.key}`).toBe("string");
            if (f.type === "text") expect(typeof get(m, `fields.${f.key}.placeholder`)).toBe("string");
            else for (const o of f.options) expect(typeof get(m, `fields.${f.key}.options.${o}`), `${lang} ${f.key}.${o}`).toBe("string");
          }
        }
      });
    }
  }

  it("keeps only known keys and allowed values", () => {
    const r = cleanDetails("company", "fundraising", { round: "seed", looking_for: ["lead", "lead", "nope", "vc"], size: "a lot", extra: "x" });
    expect(r).toEqual({ details: { round: "seed", looking_for: ["lead", "vc"] } });
  });
  it("names the first required field left empty", () => {
    expect(cleanDetails("talent", "update", { availability: "part_time" }).missing).toBe("compensation");
  });
  it("trims short text and caps it", () => {
    const r = cleanDetails("company", "launch", { launched: "  Tashbek   Pay  ", audience: "businesses" });
    expect(r.details).toEqual({ launched: "Tashbek Pay", audience: "businesses" });
  });
  it("the team and unknown kinds post freely, without a form", () => {
    expect(templateFor("team", "update")).toBeNull();
    expect(cleanDetails("team", "update", { a: "b" })).toEqual({ details: null });
  });
  it("every value fits the database shape check (strings up to 120, lists up to 6 of up to 40)", () => {
    for (const kinds of Object.values(TEMPLATES)) for (const tpl of Object.values(kinds)) for (const f of tpl!.fields) {
      if (f.type === "text") expect(f.max).toBeLessThanOrEqual(120);
      else { for (const o of f.options) expect(o.length).toBeLessThanOrEqual(40); if (f.type === "multi") expect(f.max).toBeLessThanOrEqual(6); }
    }
  });
});
