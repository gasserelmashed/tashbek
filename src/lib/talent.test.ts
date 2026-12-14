import { describe, expect, it } from "vitest";
import { fitScore, parseSkills, roleSchema, shareText, talentSchema, toAsciiDigits } from "./talent";

const role = { category: "engineering" as const, skills: ["React", "Postgres"], compensation_type: "equity" as const, work_mode: "remote" as const, hours_per_week: 20 };
const person = { primary_role: "engineering" as const, skills: ["react", "postgres", "go"], compensation_types: ["equity" as const], work_modes: ["remote" as const], sectors: [], availability_hours: 25 };

describe("talent helpers", () => {
  it("splits skills on Arabic and Latin commas, keeps them unique", () => {
    expect(parseSkills("React، Node.js, react\nتصميم")).toEqual(["React", "Node.js", "تصميم"]);
    expect(parseSkills("")).toEqual([]);
  });

  it("reads Arabic digits", () => {
    expect(toAsciiDigits("١٥٫٥")).toBe("15.5");
  });

  it("writes the share of a role", () => {
    expect(shareText({ compensation_type: "equity", equity_min: 5, equity_max: 15, revenue_share_pct: null })).toBe("5–15%");
    expect(shareText({ compensation_type: "cofounder", equity_min: 10, equity_max: 10, revenue_share_pct: null })).toBe("10%");
    expect(shareText({ compensation_type: "revenue_share", equity_min: null, equity_max: null, revenue_share_pct: 7.5 })).toBe("7.5%");
    expect(shareText({ compensation_type: "equity", equity_min: null, equity_max: null, revenue_share_pct: null })).toBeNull();
  });

  it("scores a strong fit above a weak one, and blanks never count against anyone", () => {
    const strong = fitScore(person, role);
    const weak = fitScore({ ...person, primary_role: "sales", skills: [], compensation_types: ["revenue_share"] }, role);
    expect(strong).toBe(100);
    expect(weak).toBeLessThan(strong);
    expect(fitScore({ ...person, compensation_types: [], work_modes: [], availability_hours: null }, role)).toBe(100);
  });
});

describe("talent form", () => {
  const base = { display_name: "Mona Ali", primary_role: "design", country: "EG", contact_email: "Mona@Example.com", compensation_types: ["equity"], work_modes: [], sectors: [], is_open: true };
  it("accepts a short profile and fills the rest with blanks", () => {
    const r = talentSchema.safeParse({ ...base, skills: "Figma, UX", availability_hours: "١٠" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.contact_email).toBe("mona@example.com");
      expect(r.data.skills).toEqual(["Figma", "UX"]);
      expect(r.data.availability_hours).toBe(10);
      expect(r.data.headline).toBeNull();
    }
  });
  it("rejects unknown share types and out-of-range hours", () => {
    expect(talentSchema.safeParse({ ...base, compensation_types: ["salary"] }).success).toBe(false);
    expect(talentSchema.safeParse({ ...base, availability_hours: "200" }).success).toBe(false);
  });
});

describe("role form", () => {
  const base = { title: "CTO co-founder", description: "Build the product with us from day one.", category: "engineering", compensation_type: "equity", work_mode: "remote", status: "open" };
  it("needs the share for equity roles and the percentage for revenue share", () => {
    expect(roleSchema.safeParse(base).success).toBe(false);
    expect(roleSchema.safeParse({ ...base, equity_min: "5", equity_max: "15%" }).success).toBe(true);
    expect(roleSchema.safeParse({ ...base, compensation_type: "revenue_share" }).success).toBe(false);
    expect(roleSchema.safeParse({ ...base, compensation_type: "revenue_share", revenue_share_pct: "١٠" }).success).toBe(true);
  });
  it("rejects a range that runs backwards or goes past 100%", () => {
    expect(roleSchema.safeParse({ ...base, equity_min: "20", equity_max: "5" }).success).toBe(false);
    expect(roleSchema.safeParse({ ...base, equity_max: "150" }).success).toBe(false);
  });
});
