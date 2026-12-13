import { describe, expect, it } from "vitest";
import { investorAccountSchema, investorFormValues } from "./investor-account";

const base = { display_name: "Mona Adel", kind: "angel", country: "EG", contact_email: "Mona@Example.com", ticket_currency: "USD" };

describe("investorAccountSchema", () => {
  it("accepts a minimal profile and cleans it", () => {
    const r = investorAccountSchema.safeParse({ ...base, rounds: [], sectors: [], geographies: [], instruments: [] });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.contact_email).toBe("mona@example.com");
      expect(r.data.ticket_min).toBeNull();
      expect(r.data.website).toBeNull();
    }
  });

  it("adds https to a bare website and parses money with commas", () => {
    const r = investorAccountSchema.safeParse({ ...base, website: "fund.example", ticket_min: "25,000", ticket_max: "250000", rounds: ["seed", "seed"], sectors: [], geographies: ["EG"], instruments: [] });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.website).toBe("https://fund.example");
      expect(r.data.ticket_min).toBe(25000);
      expect(r.data.rounds).toEqual(["seed"]);
    }
  });

  it("rejects a smaller max than min, unknown rounds and a bad kind", () => {
    const r = investorAccountSchema.safeParse({ ...base, kind: "bank", ticket_min: "500", ticket_max: "100", rounds: ["series_z"], sectors: [], geographies: [], instruments: [] });
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => String(i.path[0]));
    expect(paths).toEqual(expect.arrayContaining(["kind", "rounds"]));
  });

  it("flags the ticket range on its own", () => {
    const r = investorAccountSchema.safeParse({ ...base, ticket_min: "500", ticket_max: "100", rounds: [], sectors: [], geographies: [], instruments: [] });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]).toMatchObject({ path: ["ticket_max"], message: "validation.ticket_range" });
  });

  it("reads repeated checkbox fields from FormData", () => {
    const f = new FormData();
    f.set("display_name", "A B");
    f.append("sectors", "fintech");
    f.append("sectors", "health");
    const v = investorFormValues(f);
    expect(v.sectors).toEqual(["fintech", "health"]);
    expect(v.rounds).toEqual([]);
    expect(v.city).toBeUndefined();
  });
});
