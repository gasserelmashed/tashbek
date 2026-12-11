import { z } from "zod";
import {
  BENEFIT_BANDS, BENEFIT_TYPES, BUSINESS_MODELS, COST_TO_APPLY, FUNDING_BANDS, LANGUAGES, LOCATION_TYPES,
  OPPORTUNITY_TYPES, REVENUE_BANDS, STAGES, TEAM_SIZES,
} from "../taxonomy";

// The eligibility fields mirror the company fields exactly: same enums, same taxonomy.
// An empty selection is stored as null, which means "no restriction".

const url = z.string().trim().refine((v) => /^https?:\/\/[^\s]+\.[^\s]+/i.test(v), "validation.url");
const optionalUrl = z.string().trim().optional().transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\/[^\s]+\.[^\s]+/i.test(v), "validation.url");
const optionalText = (max: number) => z.string().trim().max(max, "validation.too_long").optional().transform((v) => (v ? v : null));
const nullableList = <T extends z.ZodTypeAny>(item: T) => z.array(item).optional().transform((v) => (v && v.length ? v : null));
const nullableEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.union([z.literal(""), z.enum(values)]).optional().transform((v) => (v ? v : null));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "validation.date");

export const opportunitySchema = z
  .object({
    title_ar: z.string().trim().min(2, "validation.required").max(160, "validation.too_long"),
    title_en: optionalText(160),
    type: z.enum(OPPORTUNITY_TYPES, { error: "validation.required" }),
    organizer_name: z.string().trim().min(2, "validation.required").max(160, "validation.too_long"),
    organizer_url: optionalUrl,
    description_ar: z.string().trim().min(1, "validation.required").max(5000, "validation.too_long"),
    description_en: optionalText(5000),
    application_url: url,
    deadline: date,
    starts_on: z.union([z.literal(""), date]).optional().transform((v) => (v ? v : null)),
    location_type: z.enum(LOCATION_TYPES, { error: "validation.required" }),
    location_country: z.string().optional().transform((v) => (v ? v : null)),
    location_city: optionalText(100),
    cost_to_apply: z.enum(COST_TO_APPLY),
    benefit_types: z.array(z.enum(BENEFIT_TYPES)).min(1, "validation.benefit_types"),
    benefit_amount_band: nullableEnum(BENEFIT_BANDS),
    takes_equity: z.boolean(),
    equity_percentage: optionalText(40),
    eligible_sectors: nullableList(z.string().min(1)),
    eligible_stages: nullableList(z.enum(STAGES)),
    eligible_countries: nullableList(z.string().regex(/^[A-Z]{2}$/)),
    eligible_business_models: nullableList(z.enum(BUSINESS_MODELS)),
    max_company_age_years: z.union([z.literal(""), z.coerce.number().int().min(0).max(50)]).optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    requires_legal_registration: z.boolean(),
    max_funding_raised: nullableEnum(FUNDING_BANDS),
    max_revenue: nullableEnum(REVENUE_BANDS),
    min_team_size: nullableEnum(TEAM_SIZES),
    max_team_size: nullableEnum(TEAM_SIZES),
    required_languages: nullableList(z.enum(LANGUAGES)),
    eligibility_notes: optionalText(2000),
    accepts_applications: z.boolean().optional().default(false),
    // Set by the platform team only (the accelerator actions drop it; the database pins it for members).
    organization_id: z.union([z.literal(""), z.uuid()]).optional().nullable().transform((v) => (v ? v : null)),
  })
  .superRefine((v, ctx) => {
    if (v.location_type !== "online" && !v.location_country) {
      ctx.addIssue({ code: "custom", path: ["location_country"], message: "validation.location_country" });
    }
    if (v.takes_equity && !v.equity_percentage) {
      ctx.addIssue({ code: "custom", path: ["equity_percentage"], message: "validation.equity_percentage" });
    }
    if (v.min_team_size && v.max_team_size && TEAM_SIZES.indexOf(v.min_team_size) > TEAM_SIZES.indexOf(v.max_team_size)) {
      ctx.addIssue({ code: "custom", path: ["max_team_size"], message: "validation.team_range" });
    }
  })
  .transform((v) => ({
    ...v,
    location_country: v.location_type === "online" ? null : v.location_country,
    location_city: v.location_type === "online" ? null : v.location_city,
    equity_percentage: v.takes_equity ? v.equity_percentage : null,
  }));

export type OpportunityInput = z.infer<typeof opportunitySchema>;
