import { z } from "zod";
import { CURRENCIES } from "./investor";
import { COUNTRIES } from "./taxonomy";

// Investor accounts (migration 0016). Kept apart from ./investor.ts, which is the company's own
// investor data. Values mirror the Postgres checks exactly.

export const INVESTOR_KINDS = ["angel", "angel_network", "vc", "family_office", "corporate_vc", "accelerator_fund", "government_fund", "other"] as const;
export const INVESTOR_ROUNDS = ["pre_seed", "seed", "bridge", "series_a", "series_b_plus"] as const;
export const INVESTOR_INSTRUMENTS = ["equity", "safe", "convertible_note", "revenue_based", "debt", "grant"] as const;
/** Markets offered as quick picks for "where you invest". */
export const INVESTOR_GEOGRAPHIES = ["EG", "SA", "AE", "QA", "KW", "BH", "OM", "JO", "LB", "MA", "TN", "DZ", "IQ", "NG", "KE", "TR", "GB", "US"] as const;

export type InvestorKind = (typeof INVESTOR_KINDS)[number];
export type InvestorStatus = "pending" | "approved" | "rejected";
export type AccessStatus = "pending" | "approved" | "declined" | "revoked";

export type InvestorAccount = {
  user_id: string;
  display_name: string;
  kind: InvestorKind;
  firm_name: string | null;
  title: string | null;
  website: string | null;
  linkedin_url: string | null;
  country: string;
  city: string | null;
  bio: string | null;
  contact_email: string;
  phone: string | null;
  ticket_currency: string;
  ticket_min: number | null;
  ticket_max: number | null;
  rounds: string[];
  sectors: string[];
  geographies: string[];
  instruments: string[];
  investments_count: number | null;
  portfolio: string | null;
  thesis: string | null;
  status: InvestorStatus;
  decision_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

/** What a company sees about an investor who asked for its data (public.my_investor_access_requests). */
export type AccessRequestForCompany = Pick<InvestorAccount,
  "display_name" | "kind" | "firm_name" | "title" | "website" | "linkedin_url" | "country" | "city" | "bio" | "contact_email"
  | "ticket_currency" | "ticket_min" | "ticket_max" | "rounds" | "sectors" | "geographies" | "instruments" | "investments_count" | "portfolio" | "thesis"
> & { id: string; status: AccessStatus; message: string | null; created_at: string; decided_at: string | null; investor_id: string; investor_verified: boolean };

const optionalText = (max: number) =>
  z.string().trim().max(max, "validation.too_long").optional().transform((v) => (v ? v : null));

const optionalUrl = z.string().trim().max(300, "validation.too_long").optional()
  .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null))
  .refine((v) => v === null || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v), "validation.url");

const optionalMoney = z.string().trim().optional()
  .transform((v) => (v ? v.replace(/[,\s٬]/g, "") : ""))
  .refine((v) => v === "" || (/^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= 1e15), "validation.number")
  .transform((v) => (v === "" ? null : Number(v)));

const pick = <T extends readonly string[]>(list: T, max: number) =>
  z.array(z.string()).max(max, "validation.too_long")
    .refine((a) => a.every((v) => (list as readonly string[]).includes(v)), "validation.invalid")
    .transform((a) => [...new Set(a)]);

export const investorAccountSchema = z.object({
  display_name: z.string().trim().min(2, "validation.name_length").max(120, "validation.name_length"),
  kind: z.enum(INVESTOR_KINDS, { message: "validation.required" }),
  firm_name: optionalText(160),
  title: optionalText(120),
  website: optionalUrl,
  linkedin_url: optionalUrl,
  country: z.string().regex(/^[A-Z]{2}$/, "validation.country"),
  city: optionalText(80),
  bio: optionalText(1500),
  contact_email: z.string().trim().toLowerCase().max(254, "validation.too_long").email("validation.email"),
  phone: z.string().trim().max(40, "validation.too_long").optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^[+0-9 ()-]{6,40}$/.test(v), "validation.phone"),
  ticket_currency: z.enum(CURRENCIES, { message: "validation.invalid" }),
  ticket_min: optionalMoney,
  ticket_max: optionalMoney,
  rounds: pick(INVESTOR_ROUNDS, 5),
  sectors: z.array(z.string().max(60)).max(12, "validation.too_long").transform((a) => [...new Set(a)]),
  geographies: pick(COUNTRIES, 25),
  instruments: pick(INVESTOR_INSTRUMENTS, 6),
  investments_count: z.string().trim().optional()
    .transform((v) => v ?? "")
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 100000), "validation.whole_number")
    .transform((v) => (v === "" ? null : Number(v))),
  portfolio: optionalText(1500),
  thesis: optionalText(1500),
}).superRefine((v, ctx) => {
  if (v.ticket_min !== null && v.ticket_max !== null && v.ticket_min > v.ticket_max) {
    ctx.addIssue({ code: "custom", path: ["ticket_max"], message: "validation.ticket_range" });
  }
});

export type InvestorAccountInput = z.output<typeof investorAccountSchema>;

export const ARRAY_FIELDS = ["rounds", "sectors", "geographies", "instruments"] as const;
export const TEXT_FIELDS = [
  "display_name", "kind", "firm_name", "title", "website", "linkedin_url", "country", "city", "bio", "contact_email", "phone",
  "ticket_currency", "ticket_min", "ticket_max", "investments_count", "portfolio", "thesis",
] as const;

/** Read the investor form from FormData into the shape the schema expects. */
export function investorFormValues(form: FormData) {
  const out: Record<string, unknown> = {};
  for (const k of TEXT_FIELDS) {
    const v = form.get(k);
    out[k] = v === null ? undefined : String(v);
  }
  for (const k of ARRAY_FIELDS) out[k] = form.getAll(k).map(String);
  return out;
}
