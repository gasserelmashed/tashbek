import { z } from "zod";
import { ORG_KINDS } from "../types";

// The public "join as an accelerator" form. Error messages are message keys (validation.*).

const optionalText = (max: number) =>
  z.string().trim().max(max, "validation.too_long").optional().transform((v) => (v ? v : null));

export const orgApplicationSchema = z.object({
  org_name: z.string().trim().min(2, "validation.name_length").max(160, "validation.name_length"),
  kind: z.enum(ORG_KINDS, { message: "validation.required" }),
  website: z.string().trim().max(300, "validation.too_long").optional()
    .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null))
    .refine((v) => v === null || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v), "validation.url"),
  country: z.string().regex(/^[A-Z]{2}$/, "validation.country"),
  city: optionalText(80),
  description: z.string().trim().min(20, "validation.org_description").max(1000, "validation.too_long"),
  programs: optionalText(1000),
  contact_name: z.string().trim().min(2, "validation.required").max(120, "validation.too_long"),
  contact_role: optionalText(120),
  contact_email: z.string().trim().toLowerCase().max(254, "validation.too_long").email("validation.email"),
  contact_phone: z.string().trim().max(40, "validation.too_long").optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^[+0-9 ()-]{6,40}$/.test(v), "validation.phone"),
  consent: z.literal("on", { message: "validation.consent_terms" }),
});

export type OrgApplicationInput = z.input<typeof orgApplicationSchema>;
