import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OpportunityCard } from "@/components/opportunity-card";
import { Avatar, ButtonLink, Card, Container, EmptyState, Pill, VerificationBadge } from "@/components/ui";
import { catalog } from "@/lib/data";
import { ARCHETYPE, COUNTRY, SECTOR, STAGE, label } from "@/lib/taxonomy";

export async function generateStaticParams() {
  const { startups } = await catalog();
  const list = startups.map((s) => ({ slug: s.slug }));
  return list.length ? list : [{ slug: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/startup/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { getOrg } = await catalog(slug);
  const org = getOrg(slug);
  if (!org) return {};
  return { title: `${org.name} — ${org.tagline}`, description: `${org.name}: ${org.tagline}. ${org.traction ?? ""}`, alternates: { canonical: `/startup/${slug}` } };
}

export default async function StartupPage({ params }: PageProps<"/startup/[slug]">) {
  const { slug } = await params;
  const { getOrg, getPerson, opportunitiesFor } = await catalog(slug);
  const org = getOrg(slug);
  if (!org || org.type !== "startup") notFound();
  const opps = opportunitiesFor(org.slug);

  return (
    <Container className="grid gap-8 py-10 lg:grid-cols-[300px_1fr]">
      {/* Sticky identity and action panel */}
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <Card className="p-5">
          <Avatar name={org.name} size="lg" />
          <h1 className="mt-3 text-xl font-semibold">{org.name}</h1>
          <p className="text-sm text-muted">{org.tagline}</p>
          <div className="mt-3">
            <VerificationBadge companyVerified={org.verified} />
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <Row k="Sector" v={label(SECTOR, org.sector)} href={org.sector ? `/sector/${org.sector}` : undefined} />
            <Row k="Stage" v={label(STAGE, org.stage)} />
            <Row k="Model" v={org.model} />
            <Row k="Location" v={`${org.city}, ${label(COUNTRY, org.country)}`} href={`/country/${org.country}`} />
            <Row k="Funding" v={org.fundingStatus} />
            <Row k="Founded" v={String(org.founded)} />
          </dl>
          <div className="mt-5 flex flex-col gap-2">
            <ButtonLink href={opps[0] ? `/opportunities/${opps[0].id}` : "/opportunities"}>See open roles</ButtonLink>
            <ButtonLink href="/join?as=investor" variant="secondary">Follow updates</ButtonLink>
          </div>
        </Card>
      </aside>

      <div className="space-y-8">
        <section>
          <h2 className="text-lg font-semibold">Traction</h2>
          <p className="mt-1">{org.traction ?? "Not shared yet."}</p>
          {org.needs && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">Looking for</span>
              {org.needs.map((n) => (
                <Pill key={n} tone="accent">{label(ARCHETYPE, n)}</Pill>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="text-lg font-semibold">Open opportunities</h2>
          <div className="mt-3 space-y-3">
            {opps.length ? (
              opps.map((o) => <OpportunityCard key={o.id} opp={o} org={org} />)
            ) : (
              <EmptyState title="No open roles right now" body="Follow this startup to hear when it posts one." action={{ href: "/opportunities", label: "See other open roles" }} />
            )}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Team</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {org.team.length === 0 && <li className="text-sm text-muted">Team members have not joined the platform yet.</li>}
            {org.team.map((m) => {
              const p = getPerson(m.handle);
              if (!p) return null;
              return (
                <li key={m.handle}>
                  <Link href={`/u/${p.handle}`} className="flex items-center gap-3 rounded-lg border border-line p-3 hover:bg-surface">
                    <Avatar name={p.name} />
                    <span>
                      <span className="block font-medium">{p.name}</span>
                      <span className="block text-xs text-muted">{m.role}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {org.milestones && (
          <section>
            <h2 className="text-lg font-semibold">Milestones</h2>
            <ol className="mt-3 space-y-3 border-s border-line ps-4">
              {org.milestones.map((m) => (
                <li key={m.date} className="text-sm">
                  <time className="text-xs text-muted">{m.date}</time>
                  <p>{m.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </Container>
  );
}

function Row({ k, v, href }: { k: string; v?: string; href?: string }) {
  if (!v) return null;
  return (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0 text-muted">{k}</dt>
      <dd>{href ? <Link href={href} className="hover:underline">{v}</Link> : v}</dd>
    </div>
  );
}
