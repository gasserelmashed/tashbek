import { describe, expect, it } from "vitest";
import { fluffIssue } from "./fluff";
import { completeness } from "../completeness";
import { gate } from "../matching/ai";

describe("anti-fluff check", () => {
  it("rejects empty marketing phrases in English and Arabic", () => {
    expect(fluffIssue("A revolutionary platform changing the future of commerce")?.issue).toBe("empty_phrase");
    expect(fluffIssue("نحن منصة رائدة تهدف إلى تغيير المستقبل في المنطقة")?.issue).toBe("empty_phrase");
    expect(fluffIssue("منصّة ثوريّة لخدمة الشركات الصغيرة في مصر")?.issue).toBe("empty_phrase");
  });

  it("rejects text under six words", () => {
    expect(fluffIssue("Payments for shops")?.issue).toBe("too_short");
    expect(fluffIssue("بوابة دفع للمتاجر")?.issue).toBe("too_short");
  });

  it("accepts a concrete one-liner", () => {
    expect(fluffIssue("We build a payment gateway for small merchants in Egypt")).toBeNull();
    expect(fluffIssue("نبني بوابة دفع للتجار الصغار في مصر تقبل البطاقات والمحافظ")).toBeNull();
  });
});

describe("completeness", () => {
  const required = {
    company_name: "PayLink", country: "EG", legal_status: "registered", team_size: "2_5", one_liner: "x",
    sectors: ["fintech"], business_model: ["b2b"], stage: "idea", customer_description: "x", target_markets: ["EG"],
    revenue_status: "none", funding_raised: "none", needs: ["funding"], languages: ["ar"], founder_name: "Mona",
    founder_role: "CEO", contact_email: "m@example.com",
  };

  it("lets a company with every required field enter matching", () => {
    expect(completeness(required).percent).toBe(74);
  });

  it("weights what_we_offer double and lists it first among missing fields", () => {
    const r = completeness(required);
    expect(r.missing[0]).toBe("what_we_offer");
    expect(completeness({ ...required, what_we_offer: "A merchant network" }).percent).toBe(81);
  });

  it("reaches 100 with every field filled", () => {
    expect(
      completeness({ ...required, logo_url: "x", website: "x", city: "x", founded_year: 2022, needs_detail: "x", what_we_offer: "x" }).percent,
    ).toBe(100);
  });
});

describe("quality gate", () => {
  it("sends only 4 and 5, suppresses competitors", () => {
    expect(gate(5)).toEqual({ state: "generated", passed: true });
    expect(gate(4).passed).toBe(true);
    expect(gate(3).passed).toBe(false);
    expect(gate(null).passed).toBe(false);
    expect(gate(5, true)).toEqual({ state: "suppressed", passed: false });
  });
});
