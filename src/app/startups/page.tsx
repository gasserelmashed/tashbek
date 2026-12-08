import type { Metadata } from "next";
import { Container, PageHeader } from "@/components/ui";
import { StartupDirectory } from "@/components/startup-directory";
import { catalog } from "@/lib/data";

export const metadata: Metadata = {
  title: "Startup directory",
  description: "Browse verified early-stage startups in Egypt and the Gulf by sector, stage and what they need.",
};

export default async function StartupsPage() {
  const { startups } = await catalog();
  return (
    <>
      <PageHeader eyebrow="Discover" title="Startup directory" lead="Public, verified startup profiles. Filter by sector, stage, country and the roles each team is trying to fill." />
      <Container className="py-8">
        <StartupDirectory startups={startups} />
      </Container>
    </>
  );
}
