import { describe, expect, it } from "vitest";
import { failedChecks, isEligible, daysBetween, softMismatches } from "./filters";
import { company, opportunity } from "./fixtures";

const today = "2026-12-09";

describe("hard filters", () => {
  it("passes everyone when every criterion is null", () => {
    const companies = [
      company(),
      company({ id: "c2", sectors: ["agritech"], stage: "idea", country: "MA", legal_status: "not_registered", registration_country: null }),
      company({ id: "c3", sectors: ["healthtech"], team_size: "over_50", funding_raised: "over_5m", revenue_status: "over_1m", languages: ["fr"] }),
    ];
    const open = opportunity();
    expect(companies.filter((c) => isEligible(open, c, { today }))).toHaveLength(3);
  });

  it("returns exactly the companies matching a narrow set of hard criteria", () => {
    const narrow = opportunity({ eligible_sectors: ["fintech"], eligible_stages: ["early_revenue", "growth"], eligible_countries: ["EG"] });
    const match = company();
    const wrongStage = company({ id: "x2", stage: "idea" });
    const wrongCountry = company({ id: "x3", country: "SA" });
    const eligible = [match, wrongStage, wrongCountry].filter((c) => isEligible(narrow, c, { today }));
    expect(eligible.map((c) => c.id)).toEqual(["c1"]);
    expect(failedChecks(narrow, wrongStage, { today })).toEqual(["stage"]);
    expect(failedChecks(narrow, wrongCountry, { today })).toEqual(["country"]);
  });

  it("never excludes on the company's own sector or business-model labels; the AI decides", () => {
    const opp = opportunity({ eligible_sectors: ["social_impact"], eligible_business_models: ["hardware"] });
    const labelledElsewhere = company({ sectors: ["healthtech"], business_model: ["b2c"] });
    expect(isEligible(opp, labelledElsewhere, { today })).toBe(true);
    expect(failedChecks(opp, labelledElsewhere, { today })).toEqual([]);
    expect(softMismatches(opp, labelledElsewhere)).toEqual(["sector", "business_model"]);
    expect(softMismatches(opp, company({ sectors: ["social_impact"], business_model: ["hardware"] }))).toEqual([]);
    expect(softMismatches(opportunity(), labelledElsewhere)).toEqual([]);
  });

  it("rejects companies below 60% completeness or inactive", () => {
    expect(failedChecks(opportunity(), company({ completeness: 59 }), { today })).toEqual(["company_active"]);
    expect(failedChecks(opportunity(), company({ status: "inactive" }), { today })).toEqual(["company_active"]);
  });

  it("does not notify about something closing within three days", () => {
    expect(failedChecks(opportunity({ deadline: "2026-12-11" }), company(), { today })).toEqual(["deadline"]);
    expect(isEligible(opportunity({ deadline: "2026-12-12" }), company(), { today })).toBe(true);
  });

  it("requires legal registration only when asked", () => {
    const opp = opportunity({ requires_legal_registration: true });
    expect(isEligible(opp, company({ legal_status: "registered" }), { today })).toBe(true);
    expect(failedChecks(opp, company({ legal_status: "in_progress" }), { today })).toEqual(["legal_registration"]);
  });

  it("compares bands as at-or-below", () => {
    const opp = opportunity({ max_funding_raised: "50k_250k", max_revenue: "10k_100k" });
    expect(isEligible(opp, company({ funding_raised: "50k_250k", revenue_status: "10k_100k" }), { today })).toBe(true);
    expect(failedChecks(opp, company({ funding_raised: "250k_1m" }), { today })).toEqual(["funding_ceiling"]);
    expect(failedChecks(opp, company({ revenue_status: "100k_1m" }), { today })).toEqual(["revenue_ceiling"]);
  });

  it("checks team size within min and max", () => {
    const opp = opportunity({ min_team_size: "2_5", max_team_size: "11_25" });
    expect(isEligible(opp, company({ team_size: "6_10" }), { today })).toBe(true);
    expect(failedChecks(opp, company({ team_size: "1" }), { today })).toEqual(["team_size"]);
    expect(failedChecks(opp, company({ team_size: "26_50" }), { today })).toEqual(["team_size"]);
  });

  it("checks company age, skipping companies with no founded year", () => {
    const opp = opportunity({ max_company_age_years: 3 });
    expect(isEligible(opp, company({ founded_year: 2023 }), { today })).toBe(true);
    expect(failedChecks(opp, company({ founded_year: 2021 }), { today })).toEqual(["company_age"]);
    expect(isEligible(opp, company({ founded_year: null }), { today })).toBe(true);
  });

  it("requires language overlap, business model overlap and consent", () => {
    expect(failedChecks(opportunity({ required_languages: ["fr"] }), company(), { today })).toEqual(["language"]);
    expect(failedChecks(opportunity(), company({ consent_opportunity_emails: false }), { today })).toEqual(["consent"]);
  });

  it("never matches the same pair twice, unless the check is skipped for a preview", () => {
    expect(failedChecks(opportunity(), company(), { today, alreadyMatched: true })).toEqual(["already_matched"]);
    expect(isEligible(opportunity(), company(), { today, alreadyMatched: true, skip: ["already_matched"] })).toBe(true);
  });

  it("counts calendar days", () => {
    expect(daysBetween("2026-12-09", "2026-12-12")).toBe(3);
  });
});
