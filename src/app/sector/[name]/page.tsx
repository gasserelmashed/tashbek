import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrowsePage } from "@/components/browse-page";
import { catalog } from "@/lib/data";
import { SECTOR, SECTORS } from "@/lib/taxonomy";

// Programmatic SEO: one page per meaningful sector, canonical to stop permutation sprawl.
export function generateStaticParams() {
  return SECTORS.map((s) => ({ name: s.id }));
}

export async function generateMetadata({ params }: PageProps<"/sector/[name]">): Promise<Metadata> {
  const { name } = await params;
  const s = SECTOR[name];
  return s ? { title: `${s.label} startups and equity roles`, alternates: { canonical: `/sector/${name}` } } : {};
}

export default async function SectorPage({ params }: PageProps<"/sector/[name]">) {
  const { name } = await params;
  const sector = SECTOR[name];
  if (!sector) notFound();
  const { opportunities, startups, getOrg } = await catalog();
  const list = startups.filter((s) => s.sector === name);
  const slugs = new Set(list.map((s) => s.slug));
  return (
    <BrowsePage
      eyebrow="Browse by sector"
      title={`${sector.label} startups`}
      lead={`Early-stage ${sector.label.toLowerCase()} companies in Egypt and the Gulf, and the people they're looking for.`}
      startups={list}
      opps={opportunities.filter((o) => slugs.has(o.orgSlug))}
      getOrg={getOrg}
    />
  );
}
