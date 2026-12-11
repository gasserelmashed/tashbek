import { afterEach, describe, expect, it, vi } from "vitest";
import { company, opportunity } from "./fixtures";

async function load(env: Record<string, string | undefined>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v as string);
  return import("./ai");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const reply = (status: number, body: unknown) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const fit = { reason_en: "Their tool for clinics fits the health track.", reason_ar: "أداتهم للعيادات تناسب مسار الصحة.", concern: null, score: 4 };

describe("provider choice", () => {
  it("uses Gemini's free tier by default and never the paid gateway unless asked", async () => {
    const ai = await load({ AI_PROVIDER: undefined, GEMINI_API_KEY: "k", ANTHROPIC_API_KEY: undefined, AI_MODEL: undefined, VERCEL: "1" });
    expect(ai.aiProvider()).toBe("gemini");
    expect(ai.AI_MODEL).toBe("gemini-3.5-flash-lite");
    expect(ai.AI_RPM).toBe(12);
    expect(ai.AI_RPD).toBe(400);
  });

  it("is not configured on Vercel without a Gemini key (the gateway is opt-in)", async () => {
    const ai = await load({ AI_PROVIDER: undefined, GEMINI_API_KEY: undefined, ANTHROPIC_API_KEY: undefined, VERCEL: "1" });
    expect(ai.aiProvider()).toBe("gemini");
    expect(ai.aiConfigured()).toBe(false);
    expect(await ai.aiPreflight()).toMatch(/^AI not available/);
  });

  it("keeps the gateway available by config", async () => {
    const ai = await load({ AI_PROVIDER: "gateway", AI_MODEL: undefined, VERCEL: "1" });
    expect(ai.aiProvider()).toBe("gateway");
    expect(ai.AI_MODEL).toBe("google/gemini-2.5-flash");
    expect(ai.aiConfigured()).toBe(true);
  });
});

describe("Gemini request and response", () => {
  it("sends a JSON schema without anyOf and parses the reply", async () => {
    const ai = await load({ AI_PROVIDER: undefined, GEMINI_API_KEY: "test-key", AI_MODEL: undefined, AI_REQUESTS_PER_MINUTE: "0", AI_REQUESTS_PER_DAY: "0" });
    const fetchMock = vi.fn(async () =>
      reply(200, { modelVersion: "gemini-3.5-flash-lite", candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(fit) }] } }] }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const r = await ai.assessOpportunityFit(company({}), opportunity({}), {});
    expect(r).toMatchObject({ ok: true, value: { score: 4 }, model: "gemini-3.5-flash-lite" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    const body = JSON.parse(String(init.body));
    const schema = body.generationConfig.responseFormat.text.schema;
    expect(body.generationConfig.responseFormat.text.mimeType).toBe("APPLICATION_JSON");
    expect(JSON.stringify(schema)).not.toContain("anyOf");
    expect(JSON.stringify(schema)).not.toContain("$schema");
    expect(schema.properties.concern.type).toEqual(["string", "null"]);
  });

  it("stops the whole run and marks the day used on a per-day 429", async () => {
    const ai = await load({ AI_PROVIDER: undefined, GEMINI_API_KEY: "k", AI_REQUESTS_PER_MINUTE: "0" });
    const exhaustDay = vi.fn(async () => {});
    ai.setAiPacer({ slot: async () => 0, backoff: async () => {}, quota: async () => 100, exhaustDay });
    vi.stubGlobal("fetch", vi.fn(async () => reply(429, {
      error: {
        code: 429, status: "RESOURCE_EXHAUSTED", message: "You exceeded your current quota",
        details: [
          { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] },
          { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "41s" },
        ],
      },
    })));
    const r = await ai.assessCompanyFit(company({}), company({ id: "b" }), {});
    expect(r).toMatchObject({ ok: false, fatal: true, error: ai.DAILY_LIMIT });
    expect(exhaustDay).toHaveBeenCalledOnce();
    ai.setAiPacer(null);
  });

  it("backs off for Google's retry delay on a per-minute 429 instead of hammering", async () => {
    const ai = await load({ AI_PROVIDER: undefined, GEMINI_API_KEY: "k", AI_REQUESTS_PER_MINUTE: "0" });
    const backoff = vi.fn(async () => {});
    ai.setAiPacer({ slot: async () => 0, backoff, quota: async () => 100, exhaustDay: async () => {} });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(429, { error: { message: "rate", details: [
        { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier" }] },
        { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "12.5s" },
      ] } }))
      .mockResolvedValueOnce(reply(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(fit) }] } }] }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await ai.assessOpportunityFit(company({}), opportunity({}), {});
    expect(backoff).toHaveBeenCalledWith(13);
    expect(r.ok).toBe(true);
    ai.setAiPacer(null);
  });

  it("does not call when the day's budget is used", async () => {
    const ai = await load({ AI_PROVIDER: undefined, GEMINI_API_KEY: "k" });
    ai.setAiPacer({ slot: async () => -2, backoff: async () => {}, quota: async () => 0, exhaustDay: async () => {} });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await ai.aiPreflight()).toBe(ai.DAILY_LIMIT);
    const r = await ai.assessOpportunityFit(company({}), opportunity({}), {});
    expect(r).toMatchObject({ ok: false, fatal: true, error: ai.DAILY_LIMIT });
    expect(fetchMock).not.toHaveBeenCalled();
    ai.setAiPacer(null);
  });

  it("treats a refused key as 'not available' so the work waits instead of failing", async () => {
    const ai = await load({ AI_PROVIDER: undefined, GEMINI_API_KEY: "bad", AI_REQUESTS_PER_MINUTE: "0", AI_REQUESTS_PER_DAY: "0" });
    vi.stubGlobal("fetch", vi.fn(async () => reply(400, { error: { code: 400, message: "API key not valid.", details: [
      { "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID" },
    ] } })));
    const r = await ai.assessOpportunityFit(company({}), opportunity({}), {});
    expect(r).toMatchObject({ ok: false, fatal: true });
    expect(!r.ok && r.error).toMatch(/^AI not available/);
  });
});

describe("deferring", () => {
  it("puts jobs off until after midnight Pacific when the day is used", async () => {
    const ai = await load({});
    // 15:00 UTC on Dec 11 is 07:00 in Los Angeles (PST, UTC-8): 17 hours to midnight, plus the margin.
    expect(ai.secondsToPacificMidnight(new Date("2026-12-11T15:00:00Z"), 0)).toBe(17 * 3600);
    expect(ai.deferSeconds(ai.DAILY_LIMIT, new Date("2026-12-11T15:00:00Z"))).toBe(17 * 3600 + 600);
    expect(ai.deferSeconds(`${ai.RATE_LIMITED}: out of time in this run`)).toBe(60);
    expect(ai.deferSeconds("AI not available: set GEMINI_API_KEY")).toBe(3600);
    expect(ai.deferSeconds("bad request")).toBeNull();
  });
});
