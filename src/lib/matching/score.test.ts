import { describe, expect, it } from "vitest";
import { metNeeds, ruleScore, ruleScoreParts, topByScore } from "./score";
import { company, opportunity } from "./fixtures";

const today = "2026-12-09";

describe("rule score", () => {
  it("maps company needs to opportunity benefits", () => {
    expect(metNeeds(opportunity({ benefit_types: ["cash_grant"] }), ["funding", "co_founder"])).toEqual(["funding"]);
    expect(metNeeds(opportunity({ type: "expo", benefit_types: ["in_kind"] }), ["customers", "visibility"])).toEqual(["customers", "visibility"]);
    expect(metNeeds(opportunity({ benefit_types: ["mentorship"] }), ["technical_talent", "commercial_talent", "co_founder"])).toEqual([]);
  });

  it("scores a narrow, need-meeting opportunity above an open-to-all one", () => {
    const narrow = opportunity({ eligible_sectors: ["fintech"], eligible_stages: ["early_revenue"], eligible_countries: ["EG"] });
    const open = opportunity();
    expect(ruleScore(narrow, company(), today)).toBeGreaterThan(ruleScore(open, company(), today));
  });

  it("ranks a sector-label mismatch lower without dropping it", () => {
    const opp = opportunity({ eligible_sectors: ["fintech"] });
    expect(ruleScoreParts(opp, company({ sectors: ["fintech"] }), today).sector).toBe(1);
    expect(ruleScoreParts(opp, company({ sectors: ["edtech"] }), today).sector).toBe(0);
    expect(ruleScoreParts(opportunity(), company({ sectors: ["edtech"] }), today).sector).toBe(0.3);
  });

  it("weights need-benefit overlap most", () => {
    const meets = ruleScore(opportunity({ benefit_types: ["cash_grant"] }), company({ needs: ["funding"] }), today);
    const misses = ruleScore(opportunity({ benefit_types: ["credits"] }), company({ needs: ["funding"] }), today);
    expect(meets - misses).toBeCloseTo(18, 5); // 30 * 0.6
  });

  it("treats deadlines inside 14 days as maximally urgent", () => {
    expect(ruleScoreParts(opportunity({ deadline: "2026-12-15" }), company(), today).urgency).toBe(1);
    expect(ruleScoreParts(opportunity({ deadline: "2026-12-23" }), company(), today).urgency).toBe(1);
    expect(ruleScoreParts(opportunity({ deadline: "2027-06-01" }), company(), today).urgency).toBe(0);
  });

  it("stays within 0 to 100", () => {
    const best = opportunity({
      type: "expo", benefit_types: ["cash_grant", "market_access"], eligible_sectors: ["fintech"], eligible_stages: ["early_revenue"],
      eligible_countries: ["EG"], location_type: "in_person", location_country: "EG", deadline: "2026-12-20",
    });
    const s = ruleScore(best, company({ needs: ["funding", "customers"] }), today);
    expect(s).toBeLessThanOrEqual(100);
    expect(s).toBe(100);
  });

  it("keeps the top n and records the cutoff", () => {
    const items = [5, 50, 20, 80, 10].map((rule_score, i) => ({ id: i, rule_score }));
    const { kept, cutoff, dropped } = topByScore(items, 3);
    expect(kept.map((k) => k.rule_score)).toEqual([80, 50, 20]);
    expect(cutoff).toBe(20);
    expect(dropped).toBe(2);
  });
});
