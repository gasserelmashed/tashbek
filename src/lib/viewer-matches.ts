import "server-only";
import { serverClient } from "./supabase/server";
import type { Match } from "./types";

/** The viewer's gated opportunity matches, keyed by opportunity id. RLS returns only their own. */
export async function myOpportunityMatches(companyId: string, opportunityIds?: string[]) {
  const supabase = await serverClient();
  let q = supabase.from("matches").select("*").eq("kind", "opportunity").eq("company_id", companyId).eq("passed_gate", true).neq("state", "suppressed");
  if (opportunityIds) q = q.in("opportunity_id", opportunityIds.length ? opportunityIds : ["00000000-0000-0000-0000-000000000000"]);
  const { data } = await q;
  return new Map(((data ?? []) as Match[]).map((m) => [m.opportunity_id!, m]));
}

export async function mySavedIds(companyId: string) {
  const supabase = await serverClient();
  const { data } = await supabase.from("saved_opportunities").select("opportunity_id").eq("company_id", companyId);
  return new Set((data ?? []).map((r) => r.opportunity_id as string));
}
