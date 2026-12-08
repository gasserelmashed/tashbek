import type { Metadata } from "next";
import { MatchList } from "@/components/match-list";
import { Container, PageHeader } from "@/components/ui";
import { matchesForBuilder } from "@/lib/matching";
import { getPerson, opportunities, organizations, people } from "@/lib/seed";

export const metadata: Metadata = { title: "Your matches", robots: { index: false } };

export default function MatchesPage() {
  const builders = people.filter((p) => p.terms);
  const matches = Object.fromEntries(builders.map((b) => [b.handle, matchesForBuilder(b, opportunities, organizations, people)]));
  const founders = Object.fromEntries(organizations.map((o) => [o.slug, o.team[0] ? getPerson(o.team[0].handle) : undefined]));
  return (
    <>
      <PageHeader
        eyebrow="Matches"
        title="Roles that fit your terms"
        lead="Both sides have to want the match: we rank by how well the role fits you and how well you fit the role, and show why."
      />
      <Container className="py-8">
        <MatchList builders={builders} matches={matches} founders={founders} />
      </Container>
    </>
  );
}
