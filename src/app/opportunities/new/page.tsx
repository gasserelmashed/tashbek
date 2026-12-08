import type { Metadata } from "next";
import { OpportunityComposer } from "@/components/opportunity-composer";
import { Container, PageHeader } from "@/components/ui";
import { opportunities } from "@/lib/seed";

export const metadata: Metadata = { title: "Post an opportunity", robots: { index: false } };

export default function NewOpportunityPage() {
  return (
    <>
      <PageHeader eyebrow="For founders" title="Post an opportunity" lead="Say what you offer, not only what you want. Terms are required, and your draft saves as you go." />
      <Container className="py-8">
        <OpportunityComposer comparables={opportunities} />
      </Container>
    </>
  );
}
