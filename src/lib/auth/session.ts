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
  organizations: (Pick<Organization, "id" | "slug" | "name" | "can_publish"> & { role: "admin" | "member" })[];
  /** The investor account, when this person signed up as an investor (most accounts: null). */
  investor: { display_name: string; status: "pending" | "approved" | "rejected" } | null;
  /** The talent profile, when this person signed up to work for a share (most accounts: null). */
  talent: { display_name: string; is_open: boolean; hidden_at: string | null } | null;
};

/** The signed-in user with their profile and company, once per request. Null when signed out. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await serverClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return null;
  const [{ data: profile }, { data: company }, { data: memberships }, { data: investor }, { data: talent }] = await Promise.all([
    supabase.from("profiles").select("id,email,role,locale").eq("id", uid).maybeSingle(),
    supabase.from("companies").select("*").eq("owner_id", uid).maybeSingle(),
    supabase.from("organization_members").select("role,organization:organizations(id,slug,name,can_publish)").eq("user_id", uid),
    supabase.from("investor_profiles").select("display_name,status").eq("user_id", uid).maybeSingle(),
    supabase.from("talent_profiles").select("display_name,is_open,hidden_at").eq("user_id", uid).maybeSingle(),
  ]);
  type Org = Viewer["organizations"][number];
  const organizations = ((memberships ?? []) as unknown as { role: Org["role"] | null; organization: Omit<Org, "role"> | null }[])
    .map((m) => (m.organization ? { ...m.organization, role: m.role === "admin" ? "admin" : "member" } as Org : null))
    .filter((o): o is Org => Boolean(o))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    id: uid,
    email: profile?.email ?? (claims?.claims?.email as string | undefined) ?? null,
    role: profile?.role === "operator" ? "operator" : "founder",
    locale: profile?.locale === "en" ? "en" : "ar",
    company: (company as Company | null) ?? null,
    organizations,
    investor: (investor as Viewer["investor"]) ?? null,
    talent: (talent as Viewer["talent"]) ?? null,
  };
});
