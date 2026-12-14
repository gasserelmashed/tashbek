import { describe, expect, it } from "vitest";
import { homePath, needsCompanyForm, noCompanyHome, viewerFromLookup } from "./home";

const base = { role: "founder" as const, company: null, organizations: [] as unknown[], investor: null, talent: null };

describe("homePath", () => {
  it("sends a founder without a company to the company form", () => {
    expect(homePath(base)).toBe("/onboarding");
    expect(needsCompanyForm(base)).toBe(true);
  });

  it("never sends the platform team, accelerators, investors or talent to the company form", () => {
    expect(homePath({ ...base, role: "operator" })).toBe("/admin");
    expect(homePath({ ...base, organizations: [{}] })).toBe("/org");
    expect(homePath({ ...base, investor: {} })).toBe("/investor");
    expect(homePath({ ...base, talent: {} })).toBe("/talent");
    for (const v of [{ ...base, role: "operator" as const }, { ...base, organizations: [{}] }, { ...base, investor: {} }, { ...base, talent: {} }]) {
      expect(needsCompanyForm(v)).toBe(false);
    }
  });

  it("sends anyone with a company to the dashboard, and knows their home without it", () => {
    expect(homePath({ ...base, role: "operator", company: {} })).toBe("/dashboard");
    expect(homePath({ ...base, talent: {}, company: {} })).toBe("/dashboard");
    expect(noCompanyHome({ ...base, talent: {}, company: {} })).toBe("/talent");
    expect(noCompanyHome({ ...base, company: {} })).toBe("/onboarding");
  });
});

describe("viewerFromLookup (the proxy's profile lookup)", () => {
  const home = (me: Parameters<typeof viewerFromLookup>[0]) => homePath(viewerFromLookup(me));
  it("reads every account type from embeds that come back as lists, objects or null", () => {
    expect(home({ role: "operator", companies: [], organization_members: [], investor_profiles: null, talent_profiles: null })).toBe("/admin");
    expect(home({ role: "founder", companies: { id: "c" }, organization_members: [], investor_profiles: null, talent_profiles: null })).toBe("/dashboard");
    expect(home({ role: "founder", companies: [{ id: "c" }] })).toBe("/dashboard");
    expect(home({ role: "founder", companies: null, organization_members: [{ organization_id: "o" }] })).toBe("/org");
    expect(home({ role: "founder", companies: null, organization_members: [], investor_profiles: { user_id: "u" } })).toBe("/investor");
    expect(home({ role: "founder", companies: null, organization_members: [], investor_profiles: null, talent_profiles: { user_id: "u" } })).toBe("/talent");
    expect(home({ role: "founder", companies: null, organization_members: [], investor_profiles: null, talent_profiles: [] })).toBe("/onboarding");
    expect(home({ role: null })).toBe("/onboarding");
  });
});
