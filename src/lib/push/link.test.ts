import { describe, expect, it } from "vitest";
import { appPath, pushLink } from "./link";

describe("pushLink", () => {
  it("prefixes the reader's language", () => {
    expect(pushLink("/matches?tab=companies", "en")).toBe("/en/matches?tab=companies");
    expect(pushLink("/talent#invitations", "ar")).toBe("/ar/talent#invitations");
  });
  it("falls back to the inbox for empty or outside links", () => {
    expect(pushLink(null, "ar")).toBe("/ar/notifications");
    expect(pushLink("https://evil.example/x", "ar")).toBe("/ar/notifications");
    expect(pushLink("//evil.example/x", "en")).toBe("/en/notifications");
    expect(pushLink("/\\evil.example", "en")).toBe("/en/notifications");
  });
});

describe("appPath", () => {
  const origin = "https://tashbek.vercel.app";
  it("keeps same-site paths", () => {
    expect(appPath("/ar/matches", origin)).toBe("/ar/matches");
    expect(appPath("https://tashbek.vercel.app/en/roles/1?x=1#a", origin)).toBe("/en/roles/1?x=1#a");
  });
  it("drops other sites", () => {
    expect(appPath("https://tashbek.vercel.app.evil.com/ar", origin)).toBeNull();
    expect(appPath("//evil.com/ar", origin)).toBeNull();
    expect(appPath("https://user@evil.com/", origin)).toBeNull();
  });
});
