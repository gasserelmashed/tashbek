import type { Metadata } from "next";
import { Suspense } from "react";
import { OnboardingFlow, type OnboardingState } from "@/components/onboarding-flow";
import { ButtonLink, Container, PageHeader } from "@/components/ui";
import { catalog, getViewer } from "@/lib/data";

export const metadata: Metadata = { title: "Join Tashbek", robots: { index: false } };

export default function OnboardingPage() {
  return (
    <>
      <PageHeader title="Create your profile" lead="Three steps. One account for every role you play — founder, builder, advisor, investor or program staff." />
      <Container className="py-8">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
          <Flow />
        </Suspense>
      </Container>
    </>
  );
}

const EMPTY_ONBOARDING: OnboardingState = { name: "", archetype: "", compensation: [], headline: "", country: "", skills: [], sectors: [], facets: [], hours: "", equityMin: "", equityMax: "", needsCash: "", commitment: "", start: "" };

async function Flow() {
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <div className="max-w-md rounded-lg border border-line p-6">
        <p className="font-semibold">Create an account first</p>
        <p className="mt-1 text-sm text-muted">Your profile is saved to your account, so you can come back and change your terms at any time.</p>
        <div className="mt-4 flex gap-2">
          <ButtonLink href="/login?mode=up&next=/onboarding">Create account</ButtonLink>
          <ButtonLink href="/login?next=/onboarding" variant="secondary">Sign in</ButtonLink>
        </div>
      </div>
    );
  }
  let initial: OnboardingState = EMPTY_ONBOARDING;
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
  return <OnboardingFlow initial={initial} />;
}
