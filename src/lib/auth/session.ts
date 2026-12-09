import "server-only";
import { cache } from "react";
import { serverClient } from "../supabase/server";
import type { Company } from "../types";

export type Viewer = {
  id: string;
  email: string | null;
  role: "founder" | "operator";
  locale: "ar" | "en";
  company: Company | null;
};

/** The signed-in user with their profile and company, once per request. Null when signed out. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await serverClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return null;
  const [{ data: profile }, { data: company }] = await Promise.all([
    supabase.from("profiles").select("id,email,role,locale").eq("id", uid).maybeSingle(),
    supabase.from("companies").select("*").eq("owner_id", uid).maybeSingle(),
  ]);
  return {
    id: uid,
    email: profile?.email ?? (claims?.claims?.email as string | undefined) ?? null,
    role: profile?.role === "operator" ? "operator" : "founder",
    locale: profile?.locale === "en" ? "en" : "ar",
    company: (company as Company | null) ?? null,
  };
});
