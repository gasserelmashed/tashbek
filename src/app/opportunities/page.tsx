import type { Metadata } from "next";
import { OpportunityList } from "@/components/opportunity-list";
import { ButtonLink, Container, PageHeader } from "@/components/ui";
import { catalog } from "@/lib/data";

export const metadata: Metadata = {
  title: "Equity, revenue-share and co-founder opportunities",
  description: "Every listing states its equity range, vesting, cash component and time commitment up front.",
};

export default async function OpportunitiesPage() {
  const { opportunities, organizations } = await catalog();
  return (
    <>
      <PageHeader eyebrow="Marketplace" title="Opportunities" lead="Every listing states equity range, vesting, cash and hours before you apply. Listings without terms don't publish.">
        <div className="mt-4">
          <ButtonLink href="/opportunities/new">Post an opportunity</ButtonLink>
        </div>
      </PageHeader>
      <Container className="py-8">
        <OpportunityList opps={opportunities} orgs={organizations} />
      </Container>
    </>
  );
}
