import type { MetadataRoute } from "next";
import { catalog } from "@/lib/data";
import { COUNTRIES, SECTORS } from "@/lib/taxonomy";
import { templates } from "@/lib/templates";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://tashbek.example";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { opportunities, people, programs, startups } = await catalog();
  const paths = [
    "/", "/startups", "/opportunities", "/programs", "/investors", "/templates", "/for-programs", "/trust",
    ...startups.map((s) => `/startup/${s.slug}`),
    ...opportunities.map((o) => `/opportunities/${o.id}`),
    ...people.map((p) => `/u/${p.handle}`),
    ...programs.map((p) => `/programs/${p.slug}`),
    ...templates.map((t) => `/templates/${t.slug}`),
    ...SECTORS.map((s) => `/sector/${s.id}`),
    ...COUNTRIES.map((c) => `/country/${c.id}`),
  ];
  return paths.map((p) => ({ url: `${BASE}${p}` }));
}
