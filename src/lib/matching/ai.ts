// Stage 3: the AI pass. Objective rules (country, stage, deadline, registration, ceilings) have
// already run. Whether the company is in the field the opportunity targets is decided HERE, by
// reading what the company actually does against the whole opportunity, not by the sector label
// the founder picked. One call per candidate pair, structured JSON output, one retry on invalid
// output or a refusal, then a quality gate: only a 4 or 5 ever reaches a founder.

import Anthropic from "@anthropic-ai/sdk";
import { getVercelOidcToken } from "@vercel/oidc";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Company, Opportunity } from "../types";

// Three ways to reach a model, picked with AI_PROVIDER (or by which key is set):
//  gemini    (default) Google's Gemini API with GEMINI_API_KEY, on Google AI Studio's free tier.
//            Free, but limited per minute and per day per Google Cloud project, and Google may use
//            what is sent to improve its products.
//  anthropic Claude through the Anthropic API with ANTHROPIC_API_KEY.
//  gateway   Vercel AI Gateway. Paid credits, so it is used only when AI_PROVIDER=gateway is set.
export type AiProvider = "gemini" | "anthropic" | "gateway";
const GATEWAY_URL = "https://ai-gateway.vercel.sh";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta";

export function aiProvider(): AiProvider {
  const chosen = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (chosen === "gemini" || chosen === "anthropic" || chosen === "gateway") return chosen;
  if (!process.env.GEMINI_API_KEY && process.env.ANTHROPIC_API_KEY) return "anthropic";
  return "gemini";
}

const DEFAULT_MODEL: Record<AiProvider, string> = {
  gemini: "gemini-3.5-flash-lite",
  anthropic: "claude-haiku-5-5",
  gateway: "google/gemini-2.5-flash",
};
/** A small fast model is enough for this task; override with AI_MODEL. */
export const AI_MODEL = process.env.AI_MODEL || DEFAULT_MODEL[aiProvider()];
/** Non-Anthropic models on the gateway go through its OpenAI-compatible Chat Completions endpoint. */
const viaChatCompletions = () => aiProvider() === "gateway" && !AI_MODEL.startsWith("anthropic/");

const envNumber = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return process.env[name] !== undefined && process.env[name] !== "" && Number.isFinite(v) ? v : fallback;
};
/**
 * Requests per minute and per day, shared by every worker run through the database. The defaults stay
 * under the Gemini free tier for Flash-Lite as AI Studio showed it in late 2026 (15 a minute, 500 a day);
 * the real limits for the project are in AI Studio, so set AI_REQUESTS_PER_MINUTE / AI_REQUESTS_PER_DAY
 * to match. 0 means no limit. The gateway's free tier allowed 5 a minute.
 */
export const AI_RPM = envNumber("AI_REQUESTS_PER_MINUTE", { gemini: 12, gateway: 4, anthropic: 0 }[aiProvider()]);
export const AI_RPD = envNumber("AI_REQUESTS_PER_DAY", aiProvider() === "gemini" ? 400 : 0);

/** Errors that start with this mean "try again later", not "this job is broken". */
export const RATE_LIMITED = "rate limited";
/** The day's free requests are used up: try again after midnight Pacific, when Google resets the day. */
export const DAILY_LIMIT = "rate limited: today's free AI requests are used up";
/** No usable key yet: keep the work queued rather than failing it. */
export const AI_UNAVAILABLE = "AI not available";

let nextSlot = 0;
let deadline = Number.POSITIVE_INFINITY;
/** The worker sets this so no call starts that could not finish inside the function's time limit. */
export function setAiDeadline(at: number) {
  deadline = at;
}
/** A schedule and day count shared by every worker invocation (the database); without one, pacing is per process. */
export type AiPacer = {
  /** ms to wait; -1 past the deadline; -2 the day's budget is used. */
  slot(intervalMs: number, maxWaitMs: number, dailyLimit: number): Promise<number>;
  backoff(seconds: number): Promise<void>;
  /** Requests left today. */
  quota(dailyLimit: number): Promise<number>;
  /** The provider said the day's quota is used. */
  exhaustDay(): Promise<void>;
};
let pacer: AiPacer | null = null;
export function setAiPacer(p: AiPacer | null) {
  pacer = p;
}
async function waitForSlot(): Promise<"go" | "deadline" | "daily"> {
  const now = Date.now();
  if (!AI_RPM && !(AI_RPD && pacer)) return now < deadline ? "go" : "deadline";
  const interval = AI_RPM ? 60_000 / AI_RPM : 0;
  let wait: number;
  if (pacer) {
    wait = await pacer.slot(interval, Math.max(0, deadline - now), AI_RPD);
    if (wait === -2) return "daily";
    if (wait < 0) return "deadline";
  } else {
    const slot = Math.max(now, nextSlot);
    if (slot > deadline) return "deadline";
    nextSlot = slot + interval;
    wait = slot - now;
  }
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  return "go";
}

/** Before a run starts: null when calls can go ahead, otherwise the reason to put the job off. */
export async function aiPreflight(): Promise<string | null> {
  if (!aiConfigured()) return `${AI_UNAVAILABLE}: ${missingKeyHint()}`;
  if (pacer && AI_RPD && (await pacer.quota(AI_RPD)) <= 0) return DAILY_LIMIT;
  return null;
}

/** Seconds until the Gemini free tier's day resets (midnight Pacific), plus a small margin. */
export function secondsToPacificMidnight(now = new Date(), marginSeconds = 600) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles", hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const elapsed = get("hour") * 3600 + get("minute") * 60 + get("second");
  return 86_400 - elapsed + marginSeconds;
}

/**
 * How long to put a job off when the AI stopped it for a reason that time fixes, or null to fail it.
 * Daily quota: until Google's day resets at midnight Pacific. No key yet: an hour. Per-minute limit: a minute.
 */
export function deferSeconds(message: string, now = new Date()): number | null {
  if (message.startsWith(DAILY_LIMIT)) return secondsToPacificMidnight(now);
  if (message.startsWith(AI_UNAVAILABLE)) return 3600;
  if (message.startsWith(RATE_LIMITED)) return 60;
  return null;
}

/** Calls in flight per run; more than the per-minute budget only queues reservations. */
export const AI_CONCURRENCY = AI_RPM ? Math.max(1, Math.min(10, Math.ceil(AI_RPM / 4))) : 10;
/** Hard ceiling on model calls per run, so null criteria everywhere cannot trigger a full cross-product. */
export const AI_MAX_CALLS_PER_RUN = Number(process.env.AI_MAX_CALLS_PER_RUN || 60);
export const GATE_MIN_SCORE = 4;

function missingKeyHint() {
  return { gemini: "set GEMINI_API_KEY", anthropic: "set ANTHROPIC_API_KEY", gateway: "deploy on Vercel or set AI_GATEWAY_API_KEY" }[aiProvider()];
}

export function aiConfigured() {
  switch (aiProvider()) {
    case "gemini":
      return Boolean(process.env.GEMINI_API_KEY);
    case "anthropic":
      return Boolean(process.env.ANTHROPIC_API_KEY);
    case "gateway":
      return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL === "1");
  }
}

/** Which route is in use, for the admin status page. */
export function aiRoute(): AiProvider {
  return aiProvider();
}

let direct: Anthropic | null = null;
async function anthropic() {
  if (aiProvider() === "anthropic") {
    if (!direct) direct = new Anthropic({ maxRetries: 2, timeout: 60_000 });
    return direct;
  }
  // OIDC tokens are short-lived, so build the gateway client per run rather than caching it.
  const apiKey = process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken());
  return new Anthropic({ apiKey, baseURL: GATEWAY_URL, maxRetries: 2, timeout: 60_000 });
}

// ---------------------------------------------------------------------------
// Output schemas
// ---------------------------------------------------------------------------

// Reasons come before the score so the model writes its judgement first and scores from it.
export const OpportunityFitSchema = z.object({
  reason_en: z.string(),
  reason_ar: z.string(),
  concern: z.string().nullable(),
  score: z.number().int().min(1).max(5),
});
export type OpportunityFit = z.infer<typeof OpportunityFitSchema>;

export const CompanyFitSchema = z.object({
  is_competitor: z.boolean(),
  reason_en: z.string().nullable(),
  suggestion_ar: z.string().nullable(),
  first_step_ar: z.string().nullable(),
  score: z.number().int().min(1).max(5).nullable(),
});
export type CompanyFit = z.infer<typeof CompanyFitSchema>;

// ---------------------------------------------------------------------------
// Prompts (from the build spec)
// ---------------------------------------------------------------------------

type SectorNames = Record<string, string>;
const list = (values: readonly string[] | null | undefined, names?: SectorNames) =>
  values && values.length ? values.map((v) => names?.[v] ?? v.replace(/_/g, " ")).join(", ") : "—";
const text = (v: string | null | undefined) => (v && v.trim() ? v.trim() : "—");

export function opportunityPrompt(c: Company, o: Opportunity, sectors: SectorNames) {
  const targetsSectors = Boolean(o.eligible_sectors?.length);
  const targetsModels = Boolean(o.eligible_business_models?.length);
  return `You decide whether a funding or support opportunity genuinely fits a startup.
Read BOTH sides in full: what the company actually does, sells and to whom, and what the
opportunity is really looking for (its title, description and eligibility notes, not only its tags).
Be strict. A generic answer is worse than no answer.

COMPANY
Name: ${c.company_name}
What they do: ${c.one_liner}
Customer: ${c.customer_description}
What they offer others: ${text(c.what_we_offer)}
Sector labels the founder picked: ${list(c.sectors, sectors)} | Business model labels: ${list(c.business_model)}
Stage: ${c.stage.replace(/_/g, " ")} | Country: ${c.country}
Markets: ${list(c.target_markets)} | Team: ${c.team_size.replace(/_/g, "-")} | Raised: ${c.funding_raised.replace(/_/g, " ")}
What they need: ${list(c.needs)}
Detail: ${text(c.needs_detail)}

OPPORTUNITY
Title: ${o.title_en || o.title_ar}${o.title_en && o.title_ar ? ` / ${o.title_ar}` : ""}
Type: ${o.type} | Organizer: ${o.organizer_name}
Targets sectors: ${targetsSectors ? list(o.eligible_sectors, sectors) : "any"} | Targets business models: ${targetsModels ? list(o.eligible_business_models) : "any"}
Benefit: ${list(o.benefit_types)} ${o.benefit_amount_band ? `(${o.benefit_amount_band.replace(/_/g, " ")} USD)` : ""}
Takes equity: ${o.takes_equity ? "yes" : "no"} ${o.equity_percentage ?? ""}
Description: ${(o.description_en || o.description_ar).slice(0, 2500)}
Eligibility notes: ${text(o.eligibility_notes)}
Deadline: ${o.deadline}

STEP 1 — does the company belong to who this opportunity is for?
- Founders often pick their sector labels loosely or wrongly. Ignore the labels and judge from
  what the company actually does and for whom. A company labelled "healthtech" that builds tools
  for blind users belongs in a disability or social-impact challenge; a company labelled
  "social impact" whose product has nothing to do with the opportunity's theme does not.
- If the opportunity has a theme or target group (in its title, description, notes or tags) and the
  company's actual work does not serve it, the score is 1 or 2, whatever the labels say.
- If it is open to any sector, judge only on whether it meets a stated need.

STEP 2 — return JSON only:
{
  "reason_en": "one sentence naming the specific thing about THIS company that fits (or does not fit) THIS opportunity",
  "reason_ar": "the same sentence in Arabic",
  "concern": "one short sentence if something may disqualify them, else null",
  "score": 1-5, consistent with the reason above
}

SCORING
5 = the opportunity is aimed at exactly what this company does, and it meets a stated need
4 = the company's actual work clearly fits what the opportunity targets, with real benefit
3 = plausible but unremarkable; the company would see no reason to act
2 = weak, only loosely related
1 = not a fit, or outside the opportunity's theme or target group

RULES
- Never cite a sector or stage label as the reason. Name something concrete from what the company does or needs.
- If you cannot name something specific, the score is 3 or lower.
- Do not invent facts about either side. Use only what is written above.
- reason_ar must be under 200 characters and must read as natural Arabic, not a translation.`;
}

function companyBlock(c: Company, sectors: SectorNames) {
  return `${c.one_liner} | Customer: ${c.customer_description}
Sector: ${list(c.sectors, sectors)} | Stage: ${c.stage.replace(/_/g, " ")} | Country: ${c.country}
Needs: ${list(c.needs)} | Detail: ${text(c.needs_detail)}
Offers: ${text(c.what_we_offer)}`;
}

export function companyPrompt(a: Company, b: Company, sectors: SectorNames) {
  return `You assess whether two startups could usefully work together.
Most pairs cannot. Say so rather than inventing a reason.

COMPANY A
${companyBlock(a, sectors)}

COMPANY B
${companyBlock(b, sectors)}

STEP 1 — competitor check
If A and B sell a substantially similar product or service to the same type of
customer in the same market, return {"is_competitor": true} and stop
(set every other field to null).

STEP 2 — otherwise return JSON only:
{
  "is_competitor": false,
  "reason_en": "one sentence: what each company has that the other needs, and the specific way they could work together",
  "suggestion_ar": "one or two sentences in Arabic saying the same",
  "first_step_ar": "one concrete action one of them could take this week",
  "score": 1-5, consistent with the reason above
}

SCORING
5 = one company's stated offer directly meets the other's stated need
4 = a concrete joint action exists that benefits both
3 = adjacent but no specific action; score no higher without one
2 = only loosely related
1 = no useful connection

RULES
- first_step_ar must be something doable this week, not "explore a partnership".
- Never suggest a merger, an investment, or an equity arrangement.
- If the only link is "both are startups in the same country", score 1.`;
}

// ---------------------------------------------------------------------------
// Model call with structured output, one retry, and the gate
// ---------------------------------------------------------------------------

/**
 * fatal: the failure would hit every call in the run (bad key, rate limit, outage), so the run stops
 * and is retried later rather than writing rows. Non-fatal: invalid output or a refusal for this pair,
 * written with score = null and an error note.
 */
export type AiResult<T> = { ok: true; value: T; model: string } | { ok: false; error: string; model: string; fatal: boolean };

const fatalResult = (error: string) => ({ ok: false as const, error, model: AI_MODEL, fatal: true });
const slotError = (why: "deadline" | "daily") => fatalResult(why === "daily" ? DAILY_LIMIT : `${RATE_LIMITED}: out of time in this run`);

async function callStructured<S extends z.ZodType>(prompt: string, schema: S): Promise<AiResult<z.infer<S>>> {
  let lastError = "unknown";
  if (!aiConfigured()) return fatalResult(`${AI_UNAVAILABLE}: ${missingKeyHint()}`);
  if (aiProvider() === "gemini") return callGemini(prompt, schema);
  if (viaChatCompletions()) return callChatCompletions(prompt, schema);
  let client: Anthropic;
  try {
    client = await anthropic();
  } catch (error) {
    return fatalResult(`AI Gateway auth: ${error instanceof Error ? error.message : String(error)}`);
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const go = await waitForSlot();
    if (go !== "go") return slotError(go);
    try {
      const response = await client.messages.parse({
        model: AI_MODEL,
        max_tokens: 4000,
        // Sampling parameters (temperature) are fixed on current models; effort is the lever.
        output_config: { format: zodOutputFormat(schema), effort: "medium" },
        messages: [{ role: "user", content: prompt }],
      });
      if (response.stop_reason === "refusal") {
        lastError = `refusal${response.stop_details?.category ? `: ${response.stop_details.category}` : ""}`;
        continue;
      }
      if (response.stop_reason === "max_tokens" || !response.parsed_output) {
        lastError = `invalid output (${response.stop_reason})`;
        continue;
      }
      return { ok: true, value: response.parsed_output as z.infer<S>, model: response.model };
    } catch (error) {
      // The SDK already retried transient failures; anything that reaches here affects the whole run.
      let message: string;
      if (error instanceof Anthropic.AuthenticationError) message = `${AI_UNAVAILABLE}: authentication failed`;
      else if (error instanceof Anthropic.PermissionDeniedError) message = `${AI_UNAVAILABLE}: permission denied: ${error.message.slice(0, 300)}`;
      else if (error instanceof Anthropic.BadRequestError) message = `bad request: ${error.message}`;
      else if (error instanceof Anthropic.RateLimitError) message = RATE_LIMITED;
      else if (error instanceof Anthropic.APIConnectionError) message = "connection failed";
      else if (error instanceof Anthropic.APIError) message = `api error ${error.status}: ${error.message.slice(0, 300)}`;
      else message = error instanceof Error ? error.message : String(error);
      return fatalResult(message);
    }
  }
  return { ok: false, error: lastError, model: AI_MODEL, fatal: false };
}

// ---------------------------------------------------------------------------
// Gemini API (Google AI Studio)
// ---------------------------------------------------------------------------

/**
 * Zod's JSON Schema, trimmed to what the Gemini API accepts: no $schema, and nullable fields as a type
 * array (["string", "null"]) rather than anyOf.
 */
export function geminiSchema(schema: z.ZodType): Record<string, unknown> {
  const clean = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(clean);
    if (!node || typeof node !== "object") return node;
    const { $schema: _drop, ...rest } = node as Record<string, unknown>;
    void _drop;
    const anyOf = rest.anyOf as Record<string, unknown>[] | undefined;
    if (anyOf && anyOf.every((o) => typeof o.type === "string" && Object.keys(o).every((k) => ["type", "minimum", "maximum"].includes(k)))) {
      const { anyOf: _a, ...others } = rest;
      void _a;
      const merged: Record<string, unknown> = { ...others, type: anyOf.map((o) => o.type) };
      for (const o of anyOf) for (const k of ["minimum", "maximum"]) if (k in o) merged[k] = o[k];
      return clean(merged);
    }
    return Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, clean(v)]));
  };
  return clean(z.toJSONSchema(schema, { target: "draft-7" })) as Record<string, unknown>;
}

type GeminiError = { retryAfterSeconds: number | null; daily: boolean; message: string; reason: string | null };
/** Read a Gemini error body: how long to wait, and whether it was the per-day quota. */
export function parseGeminiError(text: string): GeminiError {
  let err: { message?: string; details?: Record<string, unknown>[] } | undefined;
  try {
    const body = JSON.parse(text);
    err = (Array.isArray(body) ? body[0] : body)?.error;
  } catch {
    /* not JSON */
  }
  const details = err?.details ?? [];
  const retry = details.find((d) => String(d["@type"]).endsWith("RetryInfo"))?.retryDelay as string | undefined;
  const quotaIds = details.flatMap((d) => ((d.violations as { quotaId?: string }[] | undefined) ?? []).map((v) => v.quotaId ?? ""));
  const reason = (details.find((d) => String(d["@type"]).endsWith("ErrorInfo"))?.reason as string | undefined) ?? null;
  const message = err?.message ?? text;
  return {
    retryAfterSeconds: retry ? Math.ceil(parseFloat(retry)) : null,
    daily: quotaIds.some((q) => /PerDay/i.test(q)) || /per ?day/i.test(message),
    message: message.slice(0, 300),
    reason,
  };
}

async function callGemini<S extends z.ZodType>(prompt: string, schema: S): Promise<AiResult<z.infer<S>>> {
  const generationConfig: Record<string, unknown> = {
    temperature: 0.2,
    maxOutputTokens: 2048,
    responseFormat: { text: { mimeType: "APPLICATION_JSON", schema: geminiSchema(schema) } },
  };
  if (process.env.AI_THINKING_LEVEL) generationConfig.thinkingConfig = { thinkingLevel: process.env.AI_THINKING_LEVEL.toUpperCase() };
  const body = JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig });
  let lastError = "unknown";
  for (let attempt = 0; attempt < 3; attempt++) {
    const go = await waitForSlot();
    if (go !== "go") return slotError(go);
    let res: Response;
    try {
      res = await fetch(`${GEMINI_URL}/models/${encodeURIComponent(AI_MODEL)}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      lastError = `connection failed: ${error instanceof Error ? error.message : String(error)}`;
      continue;
    }
    if (res.status === 429) {
      const e = parseGeminiError(await res.text());
      if (e.daily) {
        // Retrying cannot help until the day turns over in California; stop every caller now.
        await pacer?.exhaustDay();
        return fatalResult(DAILY_LIMIT);
      }
      const wait = e.retryAfterSeconds ?? 60;
      nextSlot = Math.max(nextSlot, Date.now() + wait * 1000);
      await pacer?.backoff(wait);
      lastError = `${RATE_LIMITED}: ${e.message}`;
      continue;
    }
    if (res.status >= 500) {
      lastError = `api error ${res.status}: ${(await res.text()).slice(0, 300)}`;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) {
      const e = parseGeminiError(await res.text());
      const keyProblem = res.status === 401 || res.status === 403 || (e.reason ?? "").startsWith("API_KEY");
      return fatalResult(keyProblem ? `${AI_UNAVAILABLE}: Gemini key refused (${e.message})` : `api error ${res.status}: ${e.message}`);
    }
    const data = (await res.json()) as {
      modelVersion?: string;
      promptFeedback?: { blockReason?: string };
      candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const model = data.modelVersion || AI_MODEL;
    if (data.promptFeedback?.blockReason) return { ok: false, error: `refusal: ${data.promptFeedback.blockReason}`, model, fatal: false };
    const candidate = data.candidates?.[0];
    const text = (candidate?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("").trim()
      .replace(/^```(?:json)?\s*|\s*```$/g, "");
    try {
      const parsed = schema.safeParse(JSON.parse(text));
      if (parsed.success) return { ok: true, value: parsed.data as z.infer<S>, model };
      lastError = `invalid output: ${parsed.error.message.slice(0, 200)}`;
    } catch {
      lastError = `invalid output (${candidate?.finishReason ?? "no candidate"})`;
    }
    if (candidate?.finishReason === "SAFETY" || candidate?.finishReason === "PROHIBITED_CONTENT") break;
  }
  const fatal = [RATE_LIMITED, "api error", "connection"].some((p) => lastError.startsWith(p));
  return { ok: false, error: lastError, model: AI_MODEL, fatal };
}

// ---------------------------------------------------------------------------
// Vercel AI Gateway, Chat Completions (only with AI_PROVIDER=gateway)
// ---------------------------------------------------------------------------

/** Gateway Chat Completions with a JSON-schema response format; the reply is validated with zod. */
async function callChatCompletions<S extends z.ZodType>(prompt: string, schema: S): Promise<AiResult<z.infer<S>>> {
  let apiKey: string;
  try {
    apiKey = process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken());
  } catch (error) {
    return fatalResult(`AI Gateway auth: ${error instanceof Error ? error.message : String(error)}`);
  }
  const jsonSchema = z.toJSONSchema(schema, { target: "draft-7" });
  let lastError = "unknown";
  for (let attempt = 0; attempt < 3; attempt++) {
    const go = await waitForSlot();
    if (go !== "go") return slotError(go);
    let res: Response;
    try {
      res = await fetch(`${GATEWAY_URL}/v1/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          model: AI_MODEL,
          max_tokens: 4000,
          temperature: 0.2,
          response_format: { type: "json_schema", json_schema: { name: "result", schema: jsonSchema, strict: true } },
          messages: [
            { role: "system", content: `Reply with one JSON object only, matching this JSON schema:\n${JSON.stringify(jsonSchema)}` },
            { role: "user", content: prompt },
          ],
        }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      lastError = `connection failed: ${error instanceof Error ? error.message : String(error)}`;
      continue;
    }
    if (res.status === 429) {
      const text = await res.text();
      const wait = Number(res.headers.get("retry-after") || /retry after (\d+)/i.exec(text)?.[1] || 60);
      nextSlot = Math.max(nextSlot, Date.now() + wait * 1000);
      await pacer?.backoff(wait);
      lastError = `${RATE_LIMITED}: ${text.slice(0, 200)}`;
      continue;
    }
    if (res.status >= 500) {
      lastError = `api error ${res.status}: ${(await res.text()).slice(0, 300)}`;
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) return { ok: false, error: `api error ${res.status}: ${(await res.text()).slice(0, 300)}`, model: AI_MODEL, fatal: true };
    const body = (await res.json()) as { model?: string; choices?: { message?: { content?: string | null }; finish_reason?: string }[] };
    const choice = body.choices?.[0];
    const text = (choice?.message?.content ?? "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
    try {
      const parsed = schema.safeParse(JSON.parse(text));
      if (parsed.success) return { ok: true, value: parsed.data as z.infer<S>, model: body.model || AI_MODEL };
      lastError = `invalid output: ${parsed.error.message.slice(0, 200)}`;
    } catch {
      lastError = `invalid output (${choice?.finish_reason ?? "no choice"})`;
    }
  }
  const fatal = [RATE_LIMITED, "api error", "connection"].some((p) => lastError.startsWith(p));
  return { ok: false, error: lastError, model: AI_MODEL, fatal };
}


/** Keep the Arabic sentence inside the 200-character rule without cutting a word in half. */
export function clampSentence(value: string | null | undefined, max = 200) {
  const v = (value ?? "").trim();
  if (v.length <= max) return v;
  const cut = v.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20))}…`;
}

export async function assessOpportunityFit(c: Company, o: Opportunity, sectors: SectorNames) {
  const result = await callStructured(opportunityPrompt(c, o, sectors), OpportunityFitSchema);
  if (!result.ok) return result;
  const v = result.value;
  return { ...result, value: { ...v, reason_ar: clampSentence(v.reason_ar), reason_en: clampSentence(v.reason_en, 280) } };
}

export async function assessCompanyFit(a: Company, b: Company, sectors: SectorNames) {
  return callStructured(companyPrompt(a, b, sectors), CompanyFitSchema);
}

export type Gate =
  | { state: "suppressed"; passed: false }
  | { state: "generated"; passed: boolean };

/** The quality gate: persist every result, send only a 4 or 5; competitors are suppressed. */
export function gate(score: number | null, isCompetitor = false): Gate {
  if (isCompetitor) return { state: "suppressed", passed: false };
  return { state: "generated", passed: score !== null && score >= GATE_MIN_SCORE };
}

/** Run tasks with a concurrency limit. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
