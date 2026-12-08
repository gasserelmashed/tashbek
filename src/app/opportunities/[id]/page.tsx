import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ApplyPanel, DisclosureLogger } from "@/components/apply-panel";
import { TermsTable } from "@/components/terms-block";
import { Avatar, Container, Pill, VerificationBadge } from "@/components/ui";
import { candidatesForOpportunity } from "@/lib/matching";
import { catalog, getOpportunityAccess } from "@/lib/data";
import type { Opportunity } from "@/lib/types";
import { ARCHETYPE, OPP_TYPE, SKILL, STAGE, label } from "@/lib/taxonomy";

export async function generateStaticParams() {
  const { opportunities } = await catalog();
  const list = opportunities.map((o) => ({ id: o.id }));
  return list.length ? list : [{ id: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/opportunities/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { getOpportunity } = await catalog(id);
  const opp = getOpportunity(id);
  return opp ? { title: opp.title, description: opp.summary } : {};
}

export default async function OpportunityPage({ params }: PageProps<"/opportunities/[id]">) {
  const { id } = await params;
  const { getOpportunity, getOrg, getPerson, organizations, people } = await catalog(id);
  const opp = getOpportunity(id);
  if (!opp) notFound();
  const org = getOrg(opp.orgSlug)!;
  const lead = org.team[0] ? getPerson(org.team[0].handle) : undefined;
  const topCandidates = candidatesForOpportunity(opp, organizations, people).slice(0, 3);

  return (
    <Container className="grid gap-8 py-10 lg:grid-cols-[1fr_320px]">
      <article className="min-w-0 space-y-6">
        <header>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Pill tone="accent">{label(OPP_TYPE, opp.type)}</Pill>
            {opp.remoteOk && <Pill>Remote OK</Pill>}
            <Pill>{label(ARCHETYPE, opp.archetype)}</Pill>
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{opp.title}</h1>
          <Link href={`/startup/${org.slug}`} className="mt-3 flex items-center gap-3">
            <Avatar name={org.name} />
            <span>
              <span className="block font-medium">{org.name}</span>
              <span className="flex items-center gap-2 text-xs text-muted">
                {label(STAGE, org.stage)} · {org.city} <VerificationBadge companyVerified={org.verified} />
              </span>
            </span>
          </Link>
        </header>

        {/* Terms above the fold on mobile; sticky card on desktop */}
        <section className="rounded-lg border border-line bg-surface p-4 lg:hidden">
          <h2 className="mb-1 font-semibold">Terms</h2>
          <TermsTable terms={opp.terms} />
        </section>

        <section>
          <h2 className="font-semibold">The role</h2>
          <p className="mt-1 leading-relaxed">{opp.summary}</p>
          {opp.skills.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {opp.skills.map((s) => <Pill key={s}>{label(SKILL, s)}</Pill>)}
            </div>
          )}
        </section>

        <section>
          <h2 className="font-semibold">What the founder brings</h2>
          <p className="mt-1">{org.traction}</p>
          {lead && (
            <p className="mt-1 text-sm text-muted">
              Posted by <Link href={`/u/${lead.handle}`} className="text-ink hover:underline">{lead.name}</Link> — {lead.headline}
            </p>
          )}
        </section>

        <Suspense fallback={<GatedDetailView detail={null} />}>
          <GatedDetail oppId={opp.id} />
        </Suspense>

        {topCandidates.length > 0 && (
          <section>
            <h2 className="font-semibold">Builders who fit these terms</h2>
            <p className="text-sm text-muted">Shown to the poster in their pipeline. Reasons come with every suggestion.</p>
            <ul className="mt-3 space-y-2">
              {topCandidates.map((m) => (
                <li key={m.person.handle} className="rounded-lg border border-line p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <Link href={`/u/${m.person.handle}`} className="font-medium hover:underline">{m.person.name}</Link>
                    <span className="text-xs text-muted">Fit {m.score}</span>
                  </div>
                  <p className="text-xs text-muted">{m.reasons.join(" · ")}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="hidden rounded-lg border border-line bg-surface p-4 lg:block">
          <h2 className="mb-1 font-semibold">Terms</h2>
          <TermsTable terms={opp.terms} />
        </div>
        <Suspense fallback={<div className="h-40 animate-pulse rounded-lg border border-line bg-surface" />}>
          <Apply opp={opp} orgName={org.name} responseRate={lead?.responseRate ?? 0.8} medianHours={lead?.medianReplyHours ?? 24} />
        </Suspense>
        <p className="text-xs text-muted">
          Terms are set by the founder. Tashbek supplies structure, not advice — have a lawyer review any agreement before you sign.
        </p>
      </aside>
    </Container>
  );
}

async function Apply(props: { opp: Opportunity; orgName: string; responseRate: number; medianHours: number }) {
  const a = await getOpportunityAccess(props.opp.id);
  return (
    <ApplyPanel
      {...props}
      access={{ signedIn: !!a.viewer, hasProfile: !!a.viewer?.profileId, isMember: a.isMember, request: a.request, creditsLeft: a.creditsLeft }}
    />
  );
}

/** Staged disclosure: row-level security releases the detail only to members and accepted requesters. */
async function GatedDetail({ oppId }: { oppId: string }) {
  const a = await getOpportunityAccess(oppId);
  if (a.isMember && !a.gatedDetail) return null;
  return (
    <>
      <GatedDetailView detail={a.gatedDetail} member={a.isMember} />
      {a.gatedDetail && !a.isMember && <DisclosureLogger oppId={oppId} />}
    </>
  );
}

function GatedDetailView({ detail, member }: { detail: string | null; member?: boolean }) {
  return (
    <section className="rounded-lg border border-line p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Founder&apos;s private detail</h2>
        <span className="text-xs text-muted">{member ? "Visible to your team" : detail ? "Unlocked — access is logged" : "Released on an accepted request"}</span>
      </div>
      {detail ? (
        <p className="mt-2 whitespace-pre-line text-sm">{detail}</p>
      ) : (
        <div className="mt-2 select-none text-sm text-muted blur-[3px]" aria-hidden>
          xxxxxxx xxxx xxxxxxxx xx xxxxx xxxx xxxxxxx, xxxxxxxx xxxxx xxx xxxx xxxxxxxxx xxxx. xxxx xxxxx xxxxxxx xx xxx xxxx.
        </div>
      )}
    </section>
  );
}
