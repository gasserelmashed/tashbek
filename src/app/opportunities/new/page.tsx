import type { Metadata } from "next";
import { Suspense } from "react";
import { OpportunityComposer } from "@/components/opportunity-composer";
import { ButtonLink, Container, PageHeader } from "@/components/ui";
import { catalog, getViewer } from "@/lib/data";

export const metadata: Metadata = { title: "Post an opportunity", robots: { index: false } };

export default function NewOpportunityPage() {
  return (
    <>
      <PageHeader eyebrow="For founders" title="Post an opportunity" lead="Say what you offer, not only what you want. Terms are required, and your draft saves as you go." />
      <Container className="py-8">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
          <Composer />
        </Suspense>
      </Container>
    </>
  );
}

async function Composer() {
  const viewer = await getViewer();
  if (!viewer?.handle) {
    return (
      <div className="max-w-md rounded-lg border border-line p-6">
        <p className="font-semibold">{viewer ? "Finish your profile first" : "Sign in to post"}</p>
        <p className="mt-1 text-sm text-muted">Builders see who is behind every listing, so posting needs a profile.</p>
        <ButtonLink href={viewer ? "/onboarding" : "/login?next=/opportunities/new"} className="mt-4">
          {viewer ? "Finish your profile" : "Sign in"}
        </ButtonLink>
      </div>
    );
  }
  const { opportunities, startups } = await catalog();
  const mine = startups.filter((o) => o.team.some((m) => m.handle === viewer.handle)).map((o) => ({ slug: o.slug, name: o.name }));
  return <OpportunityComposer comparables={opportunities} myStartups={mine} />;
}
