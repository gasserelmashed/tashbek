import { serverClient } from "@/lib/supabase/server";

// Operator-only CSV export of every company. RLS gives operators read access to all rows.
const COLUMNS = [
  "company_name", "slug", "country", "city", "stage", "sectors", "business_model", "legal_status", "team_size",
  "revenue_status", "funding_raised", "currently_raising", "needs", "target_markets", "languages",
  "founder_name", "founder_role", "contact_email", "is_public", "allow_contact", "consent_opportunity_emails",
  "consent_company_matches", "completeness", "status", "created_at",
] as const;

function cell(value: unknown) {
  const s = Array.isArray(value) ? value.join("|") : value === null || value === undefined ? "" : String(value);
  // Neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export async function GET() {
  const supabase = await serverClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return new Response("unauthorized", { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", claims.claims.sub).single();
  if (me?.role !== "operator") return new Response("forbidden", { status: 403 });
  const { data } = await supabase.from("companies").select(COLUMNS.join(",")).order("created_at");
  const rows = ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => COLUMNS.map((c) => cell(r[c])).join(","));
  const csv = "﻿" + [COLUMNS.join(","), ...rows].join("\n");
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="companies-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
