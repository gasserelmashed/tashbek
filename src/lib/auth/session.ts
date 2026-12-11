import "server-only";
import { cache } from "react";
import { serverClient } from "../supabase/server";
import type { Company, Organization } from "../types";

export type Viewer = {
  id: string;
  email: string | null;
  role: "founder" | "operator";
  locale: "ar" | "en";
  company: Company | null;
  /** Accelerators this account belongs to (most accounts: none). */
  organizations: Pick<Organization, "id" | "slug" | "name" | "can_publish">[];
};

/** The signed-in user with their profile and company, once per request. Null when signed out. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await serverClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return null;
  const [{ data: profile }, { data: company }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("id,email,role,locale").eq("id", uid).maybeSingle(),
    supabase.from("companies").select("*").eq("owner_id", uid).maybeSingle(),
    supabase.from("organization_members").select("organization:organizations(id,slug,name,can_publish)").eq("user_id", uid),
  ]);
  const organizations = ((memberships ?? []) as unknown as { organization: Viewer["organizations"][number] | null }[])
    .map((m) => m.organization).filter((o): o is Viewer["organizations"][number] => Boolean(o))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    id: uid,
    email: profile?.email ?? (claims?.claims?.email as string | undefined) ?? null,
    role: profile?.role === "operator" ? "operator" : "founder",
    locale: profile?.locale === "en" ? "en" : "ar",
    company: (company as Company | null) ?? null,
    organizations,
  };
});
