import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrowsePage } from "@/components/browse-page";
import { catalog } from "@/lib/data";
import { COUNTRIES, COUNTRY } from "@/lib/taxonomy";

export function generateStaticParams() {
  return COUNTRIES.map((c) => ({ name: c.id }));
}

export async function generateMetadata({ params }: PageProps<"/country/[name]">): Promise<Metadata> {
  const { name } = await params;
  const c = COUNTRY[name];
  return c ? { title: `Startups and equity roles in ${c.label}`, alternates: { canonical: `/country/${name}` } } : {};
}

export default async function CountryPage({ params }: PageProps<"/country/[name]">) {
  const { name } = await params;
  const country = COUNTRY[name];
  if (!country) notFound();
  const { opportunities, startups, getOrg } = await catalog();
  const list = startups.filter((s) => s.country === name);
  const slugs = new Set(list.map((s) => s.slug));
  return (
    <BrowsePage
      eyebrow="Browse by country"
      title={`Startups in ${country.label}`}
      lead={`Verified early-stage startups in ${country.label} and the co-founders, contributors and advisors they need.`}
      startups={list}
      opps={opportunities.filter((o) => slugs.has(o.orgSlug))}
      getOrg={getOrg}
    />
  );
}
