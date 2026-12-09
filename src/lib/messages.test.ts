import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import { STEP_FIELDS } from "./validation/company";
import { opportunitySchema } from "./validation/opportunity";
import { COMPLETENESS_WEIGHTS } from "./completeness";

// Keys built at runtime (error codes, field names) are invisible to the type checker; check them here.

function flatten(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" ? flatten(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? sources(p) : /\.(ts|tsx)$/.test(f) && !f.endsWith(".test.ts") ? [readFileSync(p, "utf8")] : [];
  });
}

const arKeys = new Set(flatten(ar));
const enKeys = new Set(flatten(en));

describe("message files", () => {
  it("Arabic and English have the same keys", () => {
    expect([...arKeys].filter((k) => !enKeys.has(k))).toEqual([]);
    expect([...enKeys].filter((k) => !arKeys.has(k))).toEqual([]);
  });

  it("every string key literal in the code exists", () => {
    const code = sources(join(__dirname, "..")).join("\n");
    const literals = new Set([...code.matchAll(/"((?:validation|auth\.errors|auth\.notices|errors|admin\.errors|settings\.account)\.[a-z_]+)"/g)].map((m) => m[1]));
    expect([...literals].filter((k) => !arKeys.has(k))).toEqual([]);
  });

  it("every form field has a label", () => {
    const company = [...STEP_FIELDS[1], ...STEP_FIELDS[2], ...STEP_FIELDS[3], ...Object.keys(COMPLETENESS_WEIGHTS)];
    expect(company.filter((f) => !arKeys.has(`company.fields.${f}`))).toEqual([]);
    let node = opportunitySchema as unknown as { in?: unknown; shape?: object };
    while (node && !node.shape && node.in) node = node.in as typeof node;
    const opp = Object.keys(node.shape ?? {});
    expect(opp.length).toBeGreaterThan(20);
    expect(opp.filter((f) => !arKeys.has(`admin.fields.${f}`))).toEqual([]);
  });
});
