import "server-only";
import { serverClient } from "./supabase/server";
import type { Viewer } from "./auth/session";
import type { getT } from "./i18n";
import type { IntroKind } from "./intros";

type T = ReturnType<typeof getT>;

export type IdentityOption = { value: string; kind: IntroKind; label: string; disabledReason?: string };

/** The identities someone can be introduced as, with the reason one can't be used yet. */
export function introIdentities(viewer: Viewer, t: T): IdentityOption[] {
  const out: IdentityOption[] = [];
  if (viewer.company && viewer.company.status === "active") {
    out.push({ value: `company:${viewer.company.id}`, kind: "company", label: viewer.company.company_name,
      disabledReason: viewer.company.is_public ? undefined : t("intros.company_private") });
  }
  for (const o of viewer.organizations) out.push({ value: `organization:${o.id}`, kind: "organization", label: o.name });
  if (viewer.investor) {
    out.push({ value: "investor:", kind: "investor", label: viewer.investor.display_name,
      disabledReason: viewer.investor.status === "approved" ? undefined : t("intros.investor_pending") });
  }
  if (viewer.talent && !viewer.talent.hidden_at) {
    out.push({ value: "talent:", kind: "talent", label: viewer.talent.display_name,
      disabledReason: viewer.talent.is_open ? undefined : t("intros.talent_paused") });
  }
  return out;
}


/**
 * What the feed's Weekly Tashbek banner needs: intros waiting for an answer, and whether it is on.
 * Null when the person has no identity to be introduced as (nothing to offer them yet), or before
 * the database has Weekly Tashbek.
 */
export async function getIntroBanner(viewer: Viewer): Promise<{ pending: number; enabled: boolean } | null> {
  const canJoin = Boolean((viewer.company && viewer.company.is_public && viewer.company.status === "active") || viewer.organizations.length
    || viewer.investor?.status === "approved" || (viewer.talent && viewer.talent.is_open && !viewer.talent.hidden_at));
  const supabase = await serverClient();
  const [{ data: settings, error }, { data: pending }] = await Promise.all([
    supabase.from("intro_settings").select("enabled").eq("user_id", viewer.id).maybeSingle(),
    supabase.rpc("intro_pending_count"),
  ]);
  if (error) return null;
  const enabled = Boolean((settings as { enabled: boolean } | null)?.enabled);
  const count = typeof pending === "number" ? pending : 0;
  if (!enabled && !canJoin && !count) return null;
  return { pending: count, enabled };
}
