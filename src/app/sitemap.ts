import type { MetadataRoute } from "next";
import { getOpenOpportunities, getPublicCompanies } from "@/lib/data";
import { SITE_URL } from "@/lib/supabase/env";

const entry = (path: string): MetadataRoute.Sitemap[number] => ({
  url: `${SITE_URL}/ar${path}`,
  alternates: { languages: { ar: `${SITE_URL}/ar${path}`, en: `${SITE_URL}/en${path}` } },
});

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [opps, companies] = await Promise.all([getOpenOpportunities(), getPublicCompanies()]);
  return [
    entry(""), entry("/feed"), entry("/communities"), entry("/opportunities"), entry("/companies"), entry("/accelerators"), entry("/investors"), entry("/roles"), entry("/privacy"), entry("/terms"),
    ...opps.map((o) => entry(`/opportunities/${o.slug}`)),
    ...companies.map((c) => entry(`/companies/${c.slug}`)),
  ];
}
