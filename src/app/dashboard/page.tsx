import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { IntroResponse } from "@/components/intro-response";
import { ButtonLink, Card, Container, EmptyState, PageHeader, Pill } from "@/components/ui";
import { catalog, getInbox, getViewer } from "@/lib/data";
import { matchesForBuilder } from "@/lib/matching";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageHeader eyebrow="Dashboard" title="Loading…" />}>
      <Dashboard />
    </Suspense>
  );
}

const STATUS_LABEL = { pending: "Awaiting reply", accepted: "Accepted", declined: "Declined", expired: "Expired — credit returned" } as const;

async function Dashboard() {
  const viewer = await getViewer();
  if (!viewer?.handle) {
    return (
      <>
        <PageHeader eyebrow="Dashboard" title="Your dashboard" lead="Intro requests, matches and activity in one place." />
        <Container className="py-8">
          <EmptyState
            title={viewer ? "Finish your profile" : "Sign in to see your dashboard"}
            body={viewer ? "Set your roles and terms so we can show you what fits." : "Requests you send and receive, and roles that fit your terms, live here."}
            action={{ href: viewer ? "/onboarding" : "/login?next=/dashboard", label: viewer ? "Finish your profile" : "Sign in" }}
          />
        </Container>
      </>
    );
  }
  const [{ getPerson, getOpportunity, opportunities, organizations, people, startups }, inbox] = await Promise.all([catalog(viewer.handle), getInbox()]);
  const me = getPerson(viewer.handle);
  const suggestions = me?.terms ? matchesForBuilder(me, opportunities, organizations, people).slice(0, 3) : [];
  const incoming = inbox?.incoming.filter((r) => r.status === "pending") ?? [];
  const outgoing = inbox?.outgoing ?? [];
  const myStartups = startups.filter((o) => o.team.some((m) => m.handle === viewer.handle));
  const oppTitle = (id: string | null) => (id ? getOpportunity(id)?.title ?? "A closed opportunity" : "Direct intro");

  return (
    <>
      <PageHeader eyebrow="Dashboard" title={`Welcome back, ${(viewer.name ?? "").split(" ")[0]}`} lead="Needs action first, then suggestions, then activity." />
      <Container className="grid gap-6 py-8 lg:grid-cols-3">
        <Zone title="Needs action">
          {incoming.map((r) => (
            <Card key={r.id} className="p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium">
                  <Link href={`/u/${r.other.handle}`} className="hover:underline">{r.other.name}</Link> wants an intro
                </p>
                <Pill tone="warn">Due in {r.daysLeft}d</Pill>
              </div>
              <p className="text-xs text-muted">{oppTitle(r.opportunityId)}</p>
              <p className="mt-2 whitespace-pre-line text-sm">{r.message}</p>
              {r.answers.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-muted">
                  {r.answers.map((a, i) => <li key={i}>“{a}”</li>)}
                </ul>
              )}
              <IntroResponse id={r.id} />
            </Card>
          ))}
          {!me?.terms && me?.roles.some((r) => r === "builder" || r === "advisor") && (
            <Item title="Add your terms" body="Hours, equity range and cash need are what matching filters on." href="/onboarding" />
          )}
          {incoming.length === 0 && <p className="text-sm text-muted">Nothing waiting on you.</p>}
          {myStartups.length === 0 ? (
            <ButtonLink href="/opportunities/new" variant="secondary">Post an opportunity</ButtonLink>
          ) : (
            myStartups.map((o) => <Item key={o.slug} title={`${o.name} workspace`} body="Pipeline and open roles" href={`/s/${o.slug}`} />)
          )}
        </Zone>
        <Zone title="Suggested for you">
          {suggestions.map((m) => (
            <Item key={m.opportunity.id} title={m.opportunity.title} body={m.reasons.slice(0, 2).join(" · ")} href={`/opportunities/${m.opportunity.id}`} meta={`Fit ${m.score}`} />
          ))}
          {suggestions.length === 0 && <p className="text-sm text-muted">{me?.terms ? "No roles fit your terms yet. We'll show them here as they're posted." : "Set builder terms to get suggestions."}</p>}
          <Link href="/matches" className="text-sm text-accent">All matches →</Link>
        </Zone>
        <Zone title="Your requests">
          {outgoing.map((r) => (
            <Item
              key={r.id}
              title={oppTitle(r.opportunityId)}
              body={`To ${r.other.name} · ${STATUS_LABEL[r.status]}`}
              href={r.status === "accepted" ? "/messages" : r.opportunityId ? `/opportunities/${r.opportunityId}` : undefined}
              meta={r.status === "pending" ? `${r.daysLeft}d left` : undefined}
            />
          ))}
          {outgoing.length === 0 && <p className="text-sm text-muted">You haven&apos;t requested any intros yet.</p>}
        </Zone>
      </Container>
    </>
  );
}

function Zone({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Item({ title, body, href, meta }: { title: string; body: string; href?: string; meta?: string }) {
  const inner = (
    <Card className={`p-3 ${href ? "hover:border-muted/40" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium">{title}</p>
        {meta && <Pill>{meta}</Pill>}
      </div>
      <p className="mt-0.5 text-xs text-muted">{body}</p>
    </Card>
  );
  return href ? <Link href={href} className="block">{inner}</Link> : inner;
}
