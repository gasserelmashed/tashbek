import { z } from "zod";
import {
  BUSINESS_MODELS, FUNDING_BANDS, LANGUAGES, LEGAL_STATUSES, NEEDS, REVENUE_BANDS, STAGES, TEAM_SIZES,
} from "../taxonomy";
import { fluffIssue } from "./fluff";

// One schema per step, shared by the onboarding form, the settings form and the server action.
// Error messages are message-file keys (validation.*), translated where they are shown.

const iso = z.string().regex(/^[A-Z]{2}$/, "validation.country");
const optionalText = (max: number) =>
  z.string().trim().max(max, "validation.too_long").optional().transform((v) => (v ? v : null));

const concrete = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "validation.required")
    .max(max, "validation.too_long")
    .superRefine((value, ctx) => {
      const issue = fluffIssue(value);
      if (issue) ctx.addIssue({ code: "custom", message: issue.issue === "too_short" ? "validation.fluff_short" : "validation.fluff_phrase" });
    });

const currentYear = () => new Date().getUTCFullYear();

export const identitySchema = z
  .object({
    company_name: z.string().trim().min(2, "validation.name_length").max(100, "validation.name_length"),
    logo_url: z.string().url().nullable().optional().transform((v) => v ?? null),
    website: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null))
      .refine((v) => v === null || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v), "validation.url"),
    country: iso,
    city: optionalText(100),
    founded_year: z
      .union([z.literal(""), z.coerce.number().int()])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v))
      .refine((v) => v === null || (v >= 2000 && v <= currentYear()), "validation.founded_year"),
    legal_status: z.enum(LEGAL_STATUSES, { error: "validation.required" }),
    registration_country: z.string().optional().transform((v) => (v ? v : null)),
    team_size: z.enum(TEAM_SIZES, { error: "validation.required" }),
  })
  .superRefine((v, ctx) => {
    if (v.legal_status === "registered" && !/^[A-Z]{2}$/.test(v.registration_country ?? "")) {
      ctx.addIssue({ code: "custom", path: ["registration_country"], message: "validation.registration_country" });
    }
  })
  .transform((v) => ({ ...v, registration_country: v.legal_status === "registered" ? v.registration_country : null }));

export const businessSchema = z.object({
  one_liner: concrete(140),
  sectors: z.array(z.string().min(1)).min(1, "validation.sectors").max(3, "validation.sectors"),
  business_model: z.array(z.enum(BUSINESS_MODELS)).min(1, "validation.business_model").max(2, "validation.business_model"),
  stage: z.enum(STAGES, { error: "validation.required" }),
  customer_description: concrete(200),
  target_markets: z.array(iso).min(1, "validation.target_markets").max(5, "validation.target_markets"),
  revenue_status: z.enum(REVENUE_BANDS, { error: "validation.required" }),
  funding_raised: z.enum(FUNDING_BANDS, { error: "validation.required" }),
  currently_raising: z.boolean({ error: "validation.required" }),
});

export const needsSchema = z.object({
  needs: z.array(z.enum(NEEDS)).min(1, "validation.needs").max(4, "validation.needs"),
  needs_detail: optionalText(300),
  what_we_offer: optionalText(200),
  languages: z.array(z.enum(LANGUAGES)).min(1, "validation.languages"),
  founder_name: z.string().trim().min(2, "validation.name_length").max(100, "validation.name_length"),
  founder_role: z.string().trim().min(1, "validation.required").max(100, "validation.too_long"),
  contact_email: z.string().trim().email("validation.email"),
  phone: optionalText(40),
  is_public: z.boolean(),
  allow_contact: z.boolean(),
  consent_opportunity_emails: z.boolean(),
  consent_company_matches: z.boolean(),
});

export const consentSchema = z.object({
  consent_privacy: z.literal(true, { error: "validation.consent_privacy" }),
});

export const STEP_SCHEMAS = { 1: identitySchema, 2: businessSchema, 3: needsSchema.and(consentSchema) } as const;

export const companySchema = z.intersection(z.intersection(identitySchema, businessSchema), needsSchema);
export type CompanyInput = z.infer<typeof companySchema>;

/** Field names in form order, for focusing the first error and for linking completeness gaps. */
export const STEP_FIELDS = {
  1: ["company_name", "logo_url", "website", "country", "city", "founded_year", "legal_status", "registration_country", "team_size"],
  2: ["one_liner", "sectors", "business_model", "stage", "customer_description", "target_markets", "revenue_status", "funding_raised", "currently_raising"],
  3: ["needs", "needs_detail", "what_we_offer", "languages", "founder_name", "founder_role", "contact_email", "phone", "is_public", "allow_contact", "consent_opportunity_emails", "consent_company_matches", "consent_privacy"],
} as const;

export function fieldStep(field: string): 1 | 2 | 3 {
  for (const step of [1, 2, 3] as const) if ((STEP_FIELDS[step] as readonly string[]).includes(field)) return step;
  return 1;
}

export type FieldErrors = Record<string, string>;

export function flattenErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!out[key]) out[key] = issue.message.startsWith("validation.") ? issue.message : "validation.invalid";
  }
  return out;
}
