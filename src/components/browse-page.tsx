import { OpportunityCard } from "./opportunity-card";
import { StartupCard } from "./startup-card";
import { Container, EmptyState, PageHeader } from "./ui";
import type { Opportunity, Organization } from "@/lib/types";

export function BrowsePage({ eyebrow, title, lead, startups, opps, getOrg }: { eyebrow: string; title: string; lead: string; startups: Organization[]; opps: Opportunity[]; getOrg: (slug: string) => Organization | undefined }) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} lead={lead} />
      <Container className="grid gap-8 py-8 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 font-semibold">Startups ({startups.length})</h2>
          <div className="space-y-3">
            {startups.length ? startups.map((s) => <StartupCard key={s.slug} org={s} />) : <EmptyState title="No startups listed yet" body="Be the first to add one." action={{ href: "/join?as=founder", label: "Add your startup" }} />}
          </div>
        </section>
        <section>
          <h2 className="mb-3 font-semibold">Open roles ({opps.length})</h2>
          <div className="space-y-3">
            {opps.length ? opps.map((o) => <OpportunityCard key={o.id} opp={o} org={getOrg(o.orgSlug)!} />) : <EmptyState title="No open roles yet" body="See roles in other sectors instead." action={{ href: "/opportunities", label: "All opportunities" }} />}
          </div>
        </section>
      </Container>
    </>
  );
}
