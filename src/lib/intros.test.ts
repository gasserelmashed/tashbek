import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import { getT } from "./i18n";
import { REASON_CODES, cairoWeekStart, introOpen, programSlug, reasonLines, reasonText, sortIntros, type Intro } from "./intros";

const sql = readFileSync(join(__dirname, "../../supabase/migrations/0021_weekly_intros.sql"), "utf8");
const ctx = (locale: "ar" | "en") => ({
  t: getT(locale) as unknown as (key: string, values?: Record<string, string | number>) => string,
  locale,
  sectorName: (s: string) => (s === "fintech" ? (locale === "ar" ? "التقنية المالية" : "Fintech") : s),
});

describe("Weekly Tashbek reasons", () => {
  it("knows every reason code the database writes, in both languages", () => {
    const codes = new Set([...sql.matchAll(/'k', '([a-z_]+)'/g)].map((m) => m[1]));
    for (const c of ["raising", "seeks_funding"]) codes.add(c); // written through a case expression
    expect(codes.size).toBeGreaterThan(20);
    for (const c of codes) {
      expect(REASON_CODES as readonly string[]).toContain(c);
      expect((ar.intros.reason as Record<string, string>)[c]).toBeTruthy();
      expect((en.intros.reason as Record<string, string>)[c]).toBeTruthy();
    }
  });

  it("turns codes into sentences with sector, stage, role and program names", () => {
    expect(reasonText({ k: "invests_sector", s: ["fintech"] }, ctx("en"))).toBe("Invests in Fintech");
    expect(reasonText({ k: "invests_stage", v: "pre_revenue" }, ctx("en"))).toContain("(");
    expect(reasonText({ k: "fills_role", v: "engineering" }, ctx("ar"))).toContain("برمجة");
    expect(reasonText({ k: "open_program", slug: "x", ar: "برنامج", en: "Program" }, ctx("en"))).toContain("Program");
    expect(reasonText({ k: "shared_need", v: ["customers", "funding"] }, ctx("en"))).toContain("and");
  });

  it("skips unknown codes and reasons with missing details", () => {
    expect(reasonText({ k: "something_new" }, ctx("en"))).toBeNull();
    expect(reasonText({ k: "stage" }, ctx("en"))).toBeNull();
    expect(reasonText({ k: "invests_sector", s: [] }, ctx("en"))).toBeNull();
    expect(reasonLines([{ k: "same_country" }, { k: "same_country" }, { k: "nope" }, { k: "raising" }], ctx("en"))).toEqual(["Based in the same country", "Raising right now"]);
  });

  it("finds the program to link to", () => {
    expect(programSlug([{ k: "same_country" }, { k: "fits_program", slug: "cairo-cohort" }])).toBe("cairo-cohort");
    expect(programSlug([])).toBeNull();
  });
});

describe("Weekly Tashbek weeks and order", () => {
  it("starts the week on Sunday, Cairo time", () => {
    expect(cairoWeekStart(new Date("2026-12-21T04:00:00Z"))).toBe("2026-12-20"); // Monday morning
    expect(cairoWeekStart(new Date("2026-12-19T23:30:00Z"))).toBe("2026-12-20"); // Sunday 01:30 in Cairo
    expect(cairoWeekStart(new Date("2026-12-19T20:00:00Z"))).toBe("2026-12-13"); // still Saturday in Cairo
  });

  it("shows new intros first, then matched, waiting and closed", () => {
    const base = { other_id: "x", other: { kind: "company", id: "x", name: "A" }, other_ask: null, reasons: [], source: "auto", team_note: null,
      conversation_id: null, expires_at: "2026-12-27T06:00:00Z", matched_at: null, my_feedback: null } as const;
    const list = [
      { ...base, id: "1", week_start: "2026-12-20", state: "closed", created_at: "2026-12-20T06:00:00Z" },
      { ...base, id: "2", week_start: "2026-12-20", state: "new", created_at: "2026-12-20T06:00:00Z" },
      { ...base, id: "3", week_start: "2026-12-13", state: "new", created_at: "2026-12-13T06:00:00Z" },
      { ...base, id: "4", week_start: "2026-12-20", state: "matched", created_at: "2026-12-20T06:00:00Z" },
    ] as unknown as Intro[];
    expect(sortIntros(list).map((i) => i.id)).toEqual(["2", "4", "1", "3"]);
  });

  it("knows when an intro can still be answered", () => {
    expect(introOpen({ expires_at: "2026-12-27T06:00:00Z" }, Date.parse("2026-12-21T00:00:00Z"))).toBe(true);
    expect(introOpen({ expires_at: "2026-12-27T06:00:00Z" }, Date.parse("2026-12-28T00:00:00Z"))).toBe(false);
  });
});
