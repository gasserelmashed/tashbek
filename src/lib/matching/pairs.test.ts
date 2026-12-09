import { describe, expect, it } from "vitest";
import { pairFailedChecks, pairScore } from "./pairs";
import { company } from "./fixtures";

const now = new Date("2026-12-09T00:00:00Z");
const base = { consent_company_matches: true, completeness: 85 };

const gateway = company({ ...base, id: "a", what_we_offer: "A payment API that plugs into any point of sale in a day" });
const rivalGateway = company({
  ...base, id: "b", one_liner: "A payment gateway for small shops in Egypt", sectors: ["fintech"], business_model: ["b2b", "saas"],
  customer_description: "Retail shops with 1-10 branches that currently take cash only", what_we_offer: "Card acceptance for merchants",
});
const courier = company({
  ...base, id: "c", sectors: ["logistics"], business_model: ["b2b", "services"], stage: "growth",
  one_liner: "Same-day delivery for small retailers in Cairo and Giza",
  customer_description: "Retail shops with 1-10 branches selling online through social media",
  needs: ["customers", "technical_partner"], what_we_offer: "A network of 3,000 merchants and a field sales team in Cairo",
});

describe("company pair filters", () => {
  it("requires consent on both sides, completeness >= 70 and an offer", () => {
    expect(pairFailedChecks(gateway, { ...courier, consent_company_matches: false }, false)).toContain("consent");
    expect(pairFailedChecks(gateway, { ...courier, completeness: 65 }, false)).toContain("complete");
    expect(pairFailedChecks({ ...gateway, what_we_offer: null }, { ...courier, what_we_offer: null }, false)).toContain("offer");
    expect(pairFailedChecks(gateway, gateway, false)).toContain("self");
    expect(pairFailedChecks(gateway, courier, true)).toContain("already_matched");
  });

  it("requires shared geography", () => {
    expect(pairFailedChecks(gateway, courier, false)).toEqual([]);
    expect(pairFailedChecks(gateway, { ...courier, country: "MA", target_markets: ["MA"] }, false)).toContain("geography");
    expect(pairFailedChecks(gateway, { ...courier, country: "SA", target_markets: ["SA"] }, false)).toEqual([]);
  });
});

describe("pair score", () => {
  it("scores complementary adjacent companies above same-sector, same-model rivals", () => {
    expect(pairScore(gateway, courier, now)).toBeGreaterThan(pairScore(gateway, rivalGateway, now));
  });
});
