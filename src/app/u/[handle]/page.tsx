import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, ButtonLink, Card, Container, Pill, ResponseRate, VerificationBadge } from "@/components/ui";
import { fmtPct } from "@/lib/matching";
import { catalog } from "@/lib/data";
import { ARCHETYPE, COMMITMENT, COMP, COUNTRY, SECTOR, SKILL, label } from "@/lib/taxonomy";

export async function generateStaticParams() {
  const { people } = await catalog();
  const list = people.map((p) => ({ handle: p.handle }));
  return list.length ? list : [{ handle: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/u/[handle]">): Promise<Metadata> {
  const { handle } = await params;
  const { getPerson } = await catalog(handle);
  const p = getPerson(handle);
  return p ? { title: `${p.name} — ${p.headline}`, description: p.bio } : {};
}

const ROLE_LABEL = { founder: "Founder", builder: "Builder", advisor: "Advisor", investor: "Angel investor", program_staff: "Program staff" } as const;

// Public but contact-free: no email or phone is ever rendered (anti-scraping).
export default async function PersonPage({ params }: PageProps<"/u/[handle]">) {
  const { handle } = await params;
  const { getPerson, organizations } = await catalog(handle);
  const p = getPerson(handle);
  if (!p) notFound();
  const memberships = organizations.filter((o) => o.team.some((m) => m.handle === p.handle));

  return (
    <Container className="grid gap-8 py-10 lg:grid-cols-[300px_1fr]">
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <Card className="p-5">
          <Avatar name={p.name} size="lg" />
          <h1 className="mt-3 text-xl font-semibold">{p.name}</h1>
          <p className="text-sm text-muted">{p.headline}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.roles.map((r) => <Pill key={r} tone="accent">{ROLE_LABEL[r]}</Pill>)}
          </div>
          <div className="mt-3 space-y-1">
            <VerificationBadge tier={p.verification} />
            <p className="text-xs text-muted">
              {p.completedCollaborations} completed collaboration{p.completedCollaborations === 1 ? "" : "s"}
            </p>
            <ResponseRate rate={p.responseRate} medianHours={p.medianReplyHours} />
          </div>
          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex gap-2"><dt className="w-20 text-muted">Based in</dt><dd>{label(COUNTRY, p.location)}</dd></div>
            <div className="flex gap-2"><dt className="w-20 text-muted">Languages</dt><dd>{p.languages.join(", ")}</dd></div>
          </dl>
          <ButtonLink href="/onboarding" className="mt-5 w-full">Request intro</ButtonLink>
          <p className="mt-2 text-center text-xs text-muted">Messaging opens when they accept.</p>
        </Card>
      </aside>

      <div className="space-y-8">
        <section>
          <h2 className="text-lg font-semibold">About</h2>
          <p className="mt-1">{p.bio}</p>
        </section>

        {p.terms && (
          <section className="rounded-lg border border-line bg-surface p-4">
            <h2 className="font-semibold">Terms they&apos;re open to</h2>
            <dl className="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <Kv k="Equity expectation" v={`${fmtPct(p.terms.equityMin)} – ${fmtPct(p.terms.equityMax)}`} />
              <Kv k="Availability" v={`${label(COMMITMENT, p.terms.commitment)}, ${p.terms.hoursPerWeek}h/week`} />
              <Kv k="Needs cash" v={p.terms.needsCash ? "Yes, some" : "No"} />
              <Kv k="Earliest start" v={p.terms.earliestStart} />
              <Kv k="Open to" v={p.terms.compensation.map((c) => label(COMP, c)).join(", ")} />
              <Kv k="Looking for" v={label(ARCHETYPE, p.archetype)} />
            </dl>
          </section>
        )}

        <section>
          <h2 className="text-lg font-semibold">Skills</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.skills.map((s) => <Pill key={s}>{label(SKILL, s)}</Pill>)}
          </div>
          <p className="mt-3 text-sm text-muted">
            Interested in {p.sectorsOfInterest.map((s) => label(SECTOR, s)).join(", ")}
          </p>
        </section>

        {p.portfolio.length > 0 && (
          <section>
            <h2 className="text-lg font-semibold">Proof of work</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {p.portfolio.map((l) => <li key={l.label}><a href={l.url} className="text-accent hover:underline">{l.label}</a></li>)}
            </ul>
          </section>
        )}

        {memberships.length > 0 && (
          <section>
            <h2 className="text-lg font-semibold">Companies</h2>
            <ul className="mt-2 space-y-2">
              {memberships.map((o) => (
                <li key={o.slug}>
                  <Link href={`/startup/${o.slug}`} className="flex items-center gap-3 rounded-lg border border-line p-3 hover:bg-surface">
                    <Avatar name={o.name} size="sm" />
                    <span className="text-sm"><span className="font-medium">{o.name}</span> · {o.team.find((m) => m.handle === p.handle)?.role}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Container>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}
