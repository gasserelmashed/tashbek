import { cacheLife, cacheTag } from "next/cache";
import { publicClient } from "./supabase/public";
import { getPublicCompanies } from "./data";
import type { EquityRole } from "./talent";
import type { RoleWithCompany } from "@/components/talent/talent-ui";

// Cached public reads of the roles board. The "roles" tag is refreshed by the actions that change
// a role, and "companies" covers a company going private (its roles then drop out here too).

const ROLE_COLUMNS = "id,company_id,title,description,category,skills,compensation_type,equity_min,equity_max,revenue_share_pct,vesting_note,hours_per_week,work_mode,city,status,hidden_at,hidden_reason,created_at,updated_at,closed_at";

async function openRoles(): Promise<EquityRole[]> {
  "use cache";
  cacheTag("roles");
  cacheLife("minutes");
  const { data, error } = await publicClient().from("equity_roles").select(ROLE_COLUMNS)
    .eq("status", "open").is("hidden_at", null).order("created_at", { ascending: false }).limit(500);
  if (error) return [];
  return (data ?? []) as EquityRole[];
}

/** Open roles of public companies, newest first, each with its company's public card. */
export async function getOpenRoles(): Promise<RoleWithCompany[]> {
  const [roles, companies] = await Promise.all([openRoles(), getPublicCompanies()]);
  const byId = new Map(companies.map((c) => [c.id, c]));
  return roles.flatMap((r) => {
    const c = byId.get(r.company_id);
    if (!c) return [];
    return [{ ...r, company: { name: c.company_name, slug: c.slug, one_liner: c.one_liner, sectors: c.sectors, logo_url: c.logo_url } }];
  });
}

export async function getOpenRole(id: string): Promise<RoleWithCompany | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (await getOpenRoles()).find((r) => r.id === id) ?? null;
}

export { ROLE_COLUMNS };
