import { cacheLife, cacheTag } from "next/cache";
import { publicClient } from "./supabase/public";
import { cairoToday } from "./matching/filters";
import type { Opportunity, PublicCompany, Sector } from "./types";

// Cached public reads. Tags are invalidated by the actions that change the data:
// "opportunities" on publish/close/edit and by the nightly job, "companies" on profile saves.

export async function getSectors(): Promise<Sector[]> {
  "use cache";
  cacheTag("sectors");
  cacheLife("days");
  const { data } = await publicClient().from("sectors").select("*").order("sort_order");
  return (data ?? []) as Sector[];
}

/** Published opportunities that are still open, soonest deadline first. */
export async function getOpenOpportunities(): Promise<Opportunity[]> {
  "use cache";
  cacheTag("opportunities");
  cacheLife("hours");
  const { data } = await publicClient().from("opportunities").select("*").eq("status", "published")
    .gte("deadline", cairoToday()).order("deadline", { ascending: true });
  return (data ?? []) as Opportunity[];
}

export async function getOpportunity(slug: string): Promise<Opportunity | null> {
  "use cache";
  cacheTag("opportunities", `opportunity:${slug}`);
  cacheLife("hours");
  const { data } = await publicClient().from("opportunities").select("*").eq("slug", slug).in("status", ["published", "closed"]).maybeSingle();
  return (data as Opportunity | null) ?? null;
}

export async function getPublicCompanies(): Promise<PublicCompany[]> {
  "use cache";
  cacheTag("companies");
  cacheLife("hours");
  const { data } = await publicClient().from("public_companies").select("*").order("created_at", { ascending: false });
  return (data ?? []) as PublicCompany[];
}

export async function getPublicCompany(slug: string): Promise<PublicCompany | null> {
  "use cache";
  cacheTag("companies", `company:${slug}`);
  cacheLife("hours");
  const { data } = await publicClient().from("public_companies").select("*").eq("slug", slug).maybeSingle();
  return (data as PublicCompany | null) ?? null;
}

export function sectorName(sectors: Sector[], slug: string, locale: "ar" | "en") {
  const s = sectors.find((x) => x.slug === slug);
  return s ? (locale === "ar" ? s.name_ar : s.name_en) : slug;
}

export function oppTitle(o: Pick<Opportunity, "title_ar" | "title_en">, locale: "ar" | "en") {
  return locale === "en" ? o.title_en || o.title_ar : o.title_ar;
}

export function oppDescription(o: Pick<Opportunity, "description_ar" | "description_en">, locale: "ar" | "en") {
  return locale === "en" ? o.description_en || o.description_ar : o.description_ar;
}

/** Today's date in Cairo, cached for the hour so static pages can show "days left". */
export async function todayCairo() {
  "use cache";
  cacheLife("hours");
  return cairoToday();
}
