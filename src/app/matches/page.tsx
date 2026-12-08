import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchList } from "@/components/match-list";
import { Container, PageHeader } from "@/components/ui";
import { catalog, getViewer } from "@/lib/data";
import { matchesForBuilder } from "@/lib/matching";

export const metadata: Metadata = { title: "Your matches", robots: { index: false } };

export default function MatchesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Matches"
        title="Roles that fit your terms"
        lead="Both sides have to want the match: we rank by how well the role fits you and how well you fit the role, and show why."
      />
      <Container className="py-8">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
          <Matches />
        </Suspense>
      </Container>
    </>
  );
}

async function Matches() {
  const viewer = await getViewer();
  const { getPerson, opportunities, organizations, people } = await catalog(viewer?.handle ?? undefined);
  const me = viewer?.handle ? getPerson(viewer.handle) : undefined;
  // Signed-in builders see their own matches; everyone else can explore with example profiles.
  const builders = me?.terms ? [me] : people.filter((p) => p.terms);
  if (builders.length === 0) return <p className="text-sm text-muted">No builder profiles yet.</p>;
  const matches = Object.fromEntries(builders.map((b) => [b.handle, matchesForBuilder(b, opportunities, organizations, people)]));
  const founders = Object.fromEntries(organizations.map((o) => [o.slug, o.team[0] ? getPerson(o.team[0].handle) : undefined]));
  return <MatchList builders={builders} matches={matches} founders={founders} demo={!me?.terms} />;
}
