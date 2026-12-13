import { describe, expect, it } from "vitest";
import { INVESTOR_FIELDS, investorErrors, investorProgress, investorSchema, investorToValues, parseNumber } from "./investor";

const empty = () => Object.fromEntries(INVESTOR_FIELDS.map((f) => [f.key, f.kind === "multi" ? [] : ""]));

describe("parseNumber", () => {
  it("reads Arabic digits and separators", () => {
    expect(parseNumber("١٢٬٥٠٠")).toBe(12500);
    expect(parseNumber("1,250,000")).toBe(1250000);
    expect(parseNumber("٣٫٥")).toBe(3.5);
    expect(parseNumber("")).toBeNull();
  });
});

describe("investorSchema", () => {
  it("accepts a completely empty profile", () => {
    const r = investorSchema.safeParse({ ...empty(), currency: "EGP", founders: [], monthly_metrics: [], funding_rounds: [] });
    expect(r.success).toBe(true);
    if (r.success) {
      expect((r.data as Record<string, unknown>).mrr).toBeNull();
      expect(r.data.founders).toEqual([]);
    }
  });

  it("parses numbers, drops blank rows and sorts months", () => {
    const r = investorSchema.safeParse({
      ...empty(),
      currency: "USD",
      mrr: "12,000",
      gross_margin_pct: "62.5",
      founders: [{ name: "Mona", equity_pct: "40" }, { name: "", role: "" }],
      monthly_metrics: [{ month: "2026-11", revenue: "9000" }, { month: "2026-10", revenue: "8000" }],
      funding_rounds: [],
    });
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect((r.data as Record<string, unknown>).mrr).toBe(12000);
    expect((r.data as Record<string, unknown>).gross_margin_pct).toBe(62.5);
    expect(r.data.founders).toHaveLength(1);
    expect(r.data.monthly_metrics.map((m: { month: string }) => m.month)).toEqual(["2026-10", "2026-11"]);
  });

  it("rejects bad values with message keys", () => {
    const r = investorSchema.safeParse({
      ...empty(),
      currency: "EGP",
      mrr: "abc",
      gross_margin_pct: "250",
      pitch_deck_url: "not a link",
      founders: [{ role: "CTO" }],
      monthly_metrics: [{ revenue: "5" }],
      funding_rounds: [],
    });
    expect(r.success).toBe(false);
    if (r.success) return;
    const e = investorErrors(r.error);
    expect(e.mrr).toMatch(/^validation\./);
    expect(e.gross_margin_pct).toBe("validation.number_range");
    expect(e.pitch_deck_url).toBe("validation.url");
    expect(e["founders.0.name"]).toBe("validation.required");
    expect(e["monthly_metrics.0.month"]).toBe("validation.month");
  });

  it("flags ownership and use of funds over 100%", () => {
    const r = investorSchema.safeParse({
      currency: "EGP",
      founders_ownership_pct: "80",
      investors_ownership_pct: "30",
      uof_product_pct: "60",
      uof_marketing_pct: "50",
    });
    expect(r.success).toBe(false);
    if (r.success) return;
    const e = investorErrors(r.error);
    expect(e.esop_pct).toBe("validation.total_over_100");
    expect(e.uof_other_pct).toBe("validation.total_over_100");
  });

  it("counts progress from a saved row", () => {
    const values = investorToValues({ mrr: 100, is_profitable: false, founders: [{ name: "A" }] });
    expect(investorProgress(values).filled).toBeGreaterThanOrEqual(3);
  });
});
