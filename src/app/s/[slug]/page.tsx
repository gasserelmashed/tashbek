import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Container, PageHeader, Pill } from "@/components/ui";
import { candidatesForOpportunity } from "@/lib/matching";
import { catalog } from "@/lib/data";

export const metadata: Metadata = { title: "Startup workspace", robots: { index: false } };

export async function generateStaticParams() {
  const { startups } = await catalog();
  const list = startups.map((s) => ({ slug: s.slug }));
  return list.length ? list : [{ slug: "__none__" }];
}

const COLUMNS = ["New", "Reviewing", "In conversation", "Trial", "Agreed", "Declined"] as const;

// Workspace scoped to the startup, not to a person: co-founders manage it jointly.
export default async function StartupWorkspace({ params }: PageProps<"/s/[slug]">) {
  const { slug } = await params;
  const { getOrg, opportunitiesFor, organizations, people } = await catalog(slug);
  const org = getOrg(slug);
  if (!org || org.type !== "startup") notFound();
  const opps = opportunitiesFor(slug);
  const opp = opps[0];
  const candidates = opp ? candidatesForOpportunity(opp, organizations, people) : [];
  const placed = candidates.map((c, i) => ({ ...c, column: COLUMNS[i % 4] }));

  return (
    <>
      <PageHeader eyebrow={`${org.name} workspace`} title={opp ? opp.title : "No open opportunities"} lead="Applicant pipeline. Declining requires a reason, and the applicant receives it — silent rejection is what makes people leave.">
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {opps.map((o) => <Pill key={o.id} tone={o.id === opp?.id ? "accent" : "neutral"}>{o.title}</Pill>)}
        </div>
      </PageHeader>
      <Container className="py-8">
        <div className="grid gap-3 overflow-x-auto md:grid-cols-3 xl:grid-cols-6">
          {COLUMNS.map((col) => {
            const items = placed.filter((p) => p.column === col);
            return (
              <section key={col} className="min-w-48 rounded-lg bg-surface p-2">
                <h2 className="flex justify-between px-1 pb-2 text-xs font-semibold text-muted">{col}<span>{items.length}</span></h2>
                <ul className="space-y-2">
                  {items.map((c) => (
                    <li key={c.person.handle} className="rounded-md border border-line bg-white p-2 text-sm">
                      <Link href={`/u/${c.person.handle}`} className="flex items-center gap-2 font-medium hover:underline">
                        <Avatar name={c.person.name} size="sm" />
                        {c.person.name}
                      </Link>
                      <p className="mt-1 text-xs text-muted">{c.reasons[0]}</p>
                      <p className="mt-1 text-xs">Fit {c.score}</p>
                    </li>
                  ))}
                  {items.length === 0 && <li className="px-1 text-xs text-muted">Empty</li>}
                </ul>
              </section>
            );
          })}
        </div>
      </Container>
    </>
  );
}
