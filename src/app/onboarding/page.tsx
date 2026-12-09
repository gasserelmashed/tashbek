import type { Metadata } from "next";
import { Suspense } from "react";
import { OnboardingFlow, type OnboardingState } from "@/components/onboarding-flow";
import { ButtonLink, Container, PageHeader } from "@/components/ui";
import { catalog, getViewer, type Viewer } from "@/lib/data";
import { SEGMENT, isSegment } from "@/lib/segments";
import type { RoleFacet } from "@/lib/types";

export const metadata: Metadata = { title: "Join Tashbek", robots: { index: false } };

const LEAD: Record<RoleFacet, string> = {
  founder: "Tell builders who you are. Next you'll post your first role, with its terms.",
  builder: "Your skills and terms decide which roles we show you, so a few minutes here saves you hours later.",
  advisor: "Your expertise and the time you can give decide which startups we suggest.",
  investor: "A short profile so founders know who is following them.",
  program_staff: "A short profile, then we'll help you set up your program.",
};

export default function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  return (
    <Suspense fallback={<PageHeader title="Set up your profile" />}>
      <Flow searchParams={searchParams} />
    </Suspense>
  );
}

const EMPTY_ONBOARDING: OnboardingState = { name: "", archetype: "", compensation: [], headline: "", country: "", skills: [], sectors: [], facets: [], hours: "", equityMin: "", equityMax: "", needsCash: "", commitment: "", start: "" };

async function Flow({ searchParams }: { searchParams: PageProps<"/onboarding">["searchParams"] }) {
  const [{ as }, viewer] = await Promise.all([searchParams, getViewer()]);
  const primary = isSegment(as) ? as : (viewer?.segment ?? null);
  const seg = primary ? SEGMENT[primary] : null;
  return (
    <>
      <PageHeader
        eyebrow={seg ? `Joining as ${seg.asName}` : undefined}
        title={viewer?.handle ? "Your roles and terms" : "Set up your profile"}
        lead={primary ? LEAD[primary] : "Three steps. One account for every role you play."}
      />
      <Container className="py-8">
        <Body viewer={viewer} primary={primary} />
      </Container>
    </>
  );
}

async function Body({ viewer, primary }: { viewer: Viewer | null; primary: RoleFacet | null }) {
  if (!viewer) {
    return (
      <div className="max-w-md rounded-lg border border-line p-6">
        <p className="font-semibold">Create an account first</p>
        <p className="mt-1 text-sm text-muted">Your profile is saved to your account, so you can come back and change your terms at any time.</p>
        <div className="mt-4 flex gap-2">
          <ButtonLink href={primary ? `/join?as=${primary}` : "/join"}>Create account</ButtonLink>
          <ButtonLink href="/login?next=/onboarding" variant="secondary">Sign in</ButtonLink>
        </div>
      </div>
    );
  }
  let initial: OnboardingState = { ...EMPTY_ONBOARDING, facets: primary ? [primary] : [] };
  if (viewer.handle) {
    const { getPerson } = await catalog(viewer.handle);
    const p = getPerson(viewer.handle);
    if (p) {
      initial = {
        name: p.name, headline: p.headline, country: p.location, skills: p.skills, sectors: p.sectorsOfInterest, facets: p.roles, archetype: p.archetype,
        hours: p.terms ? String(p.terms.hoursPerWeek) : "", equityMin: p.terms ? String(p.terms.equityMin) : "", equityMax: p.terms ? String(p.terms.equityMax) : "",
        needsCash: p.terms ? (p.terms.needsCash ? "yes" : "no") : "", commitment: p.terms?.commitment ?? "", start: p.terms?.earliestStart ?? "", compensation: p.terms?.compensation ?? [],
      };
    }
  }
  return <OnboardingFlow initial={initial} primary={primary} />;
}
