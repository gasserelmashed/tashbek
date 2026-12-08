import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Avatar, ButtonLink, Card, Container, Pill, VerificationBadge } from "@/components/ui";
import { catalog } from "@/lib/data";
import { COUNTRY, SECTOR, label } from "@/lib/taxonomy";

export async function generateStaticParams() {
  const { programs } = await catalog();
  const list = programs.map((p) => ({ slug: p.slug }));
  return list.length ? list : [{ slug: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/programs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { getOrg } = await catalog(slug);
  const p = getOrg(slug);
  return p ? { title: p.name, description: p.tagline } : {};
}

export default async function ProgramPage({ params }: PageProps<"/programs/[slug]">) {
  const { slug } = await params;
  const { getOrg } = await catalog(slug);
  const p = getOrg(slug);
  if (!p?.program) notFound();
  const pr = p.program;
  return (
    <Container className="grid gap-8 py-10 lg:grid-cols-[1fr_320px]">
      <div>
        <div className="flex items-center gap-3">
          <Avatar name={p.name} size="lg" />
          <div>
            <h1 className="text-2xl font-semibold">{p.name}</h1>
            <p className="text-muted">{p.tagline}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <VerificationBadge companyVerified={p.verified} />
          {!p.claimed && <Pill tone="warn">Unclaimed — built from public sources</Pill>}
        </div>
        <section className="mt-8">
          <h2 className="font-semibold">Focus</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">{pr.focus.map((f) => <Pill key={f}>{label(SECTOR, f)}</Pill>)}</div>
        </section>
        <section className="mt-6">
          <h2 className="font-semibold">Past companies</h2>
          <p className="mt-1 text-sm">{pr.pastCompanies.join(", ")}</p>
        </section>
        <section className="mt-6">
          <h2 className="font-semibold">How applying works here</h2>
          <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm text-muted">
            <li>Your startup profile pre-fills the application.</li>
            <li>Track status: submitted, under review, interview, decided.</li>
            <li>Every decision comes with a reason. If it&apos;s a no, we show you three other open programs that fit.</li>
          </ol>
        </section>
      </div>
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <Card className="p-4">
          <dl className="divide-y divide-line text-sm">
            <Row k="Terms" v={pr.equityTaken} />
            {pr.stipend && <Row k="Support" v={pr.stipend} />}
            <Row k="Cohort size" v={String(pr.cohortSize)} />
            <Row k="Deadline" v={pr.deadline} />
            <Row k="Location" v={`${p.city}, ${label(COUNTRY, p.country)}`} />
          </dl>
          <ButtonLink href="/onboarding" className="mt-4 w-full">Apply with your profile</ButtonLink>
          {!p.claimed && <ButtonLink href="/for-programs" variant="ghost" className="mt-2 w-full">Run this program? Claim it</ButtonLink>}
        </Card>
      </aside>
    </Container>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-muted">{k}</dt>
      <dd className="text-end font-medium">{v}</dd>
    </div>
  );
}
