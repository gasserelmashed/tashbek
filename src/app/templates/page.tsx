import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageHeader } from "@/components/ui";
import { templates } from "@/lib/templates";
import { Disclaimer } from "@/components/disclaimer";

export const metadata: Metadata = {
  title: "Free equity agreement templates",
  description: "Open outlines for contributor, advisor and co-founder agreements with vesting and cliff — free, no signup.",
};

export default function TemplatesPage() {
  return (
    <>
      <PageHeader eyebrow="Free tools" title="Agreement templates" lead="Open, plain-language outlines for the agreements startups use when they can't pay cash yet. No signup needed." />
      <Container className="py-8">
        <ul className="grid gap-4 md:grid-cols-3">
          {templates.map((t) => (
            <li key={t.slug} className="relative flex flex-col rounded-lg border border-line p-5 hover:border-muted/40">
              <h2 className="font-semibold"><Link href={`/templates/${t.slug}`} className="after:absolute after:inset-0">{t.title}</Link></h2>
              <p className="mt-1 flex-1 text-sm text-muted">{t.summary}</p>
              <p className="mt-3 text-xs">Typical: <span className="font-medium">{t.typicalTerms}</span></p>
            </li>
          ))}
        </ul>
        <Disclaimer />
      </Container>
    </>
  );
}
