import { describe, expect, it } from "vitest";
import { homePath, needsCompanyForm } from "./home";

const base = { role: "founder" as const, company: null, organizations: [] as unknown[], investor: null };

describe("homePath", () => {
  it("sends a founder without a company to the company form", () => {
    expect(homePath(base)).toBe("/onboarding");
    expect(needsCompanyForm(base)).toBe(true);
  });
  it("never sends the platform team, accelerators or investors to the company form", () => {
    expect(homePath({ ...base, role: "operator" })).toBe("/admin");
    expect(homePath({ ...base, organizations: [{}] })).toBe("/org");
    expect(homePath({ ...base, investor: {} })).toBe("/investor");
    for (const v of [{ ...base, role: "operator" as const }, { ...base, organizations: [{}] }, { ...base, investor: {} }]) {
      expect(needsCompanyForm(v)).toBe(false);
    }
  });
  it("sends anyone with a company to the dashboard", () => {
    expect(homePath({ ...base, role: "operator", company: {} })).toBe("/dashboard");
  });
});
