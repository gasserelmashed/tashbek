import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink, Container, PageHeader } from "@/components/ui";
import { getTemplate, templates } from "@/lib/templates";
import { Disclaimer } from "@/components/disclaimer";

export function generateStaticParams() {
  return templates.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: PageProps<"/templates/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const t = getTemplate(slug);
  return t ? { title: `${t.title} — free template`, description: t.summary } : {};
}

export default async function TemplatePage({ params }: PageProps<"/templates/[slug]">) {
  const { slug } = await params;
  const t = getTemplate(slug);
  if (!t) notFound();
  return (
    <>
      <PageHeader eyebrow="Free template" title={t.title} lead={t.summary} />
      <Container className="py-8">
        <p className="text-sm">Typical terms: <span className="font-medium">{t.typicalTerms}</span></p>
        <ol className="mt-6 max-w-3xl space-y-4">
          {t.clauses.map((c, i) => (
            <li key={c.heading} className="rounded-lg border border-line p-4">
              <p className="font-semibold"><span className="text-muted">{i + 1}.</span> {c.heading}</p>
              <p className="mt-1 text-sm text-muted">{c.plain}</p>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex gap-3">
          <ButtonLink href="/opportunities/new">Post a role with these terms</ButtonLink>
          <ButtonLink href="/templates" variant="secondary">All templates</ButtonLink>
        </div>
        <Disclaimer />
      </Container>
    </>
  );
}
