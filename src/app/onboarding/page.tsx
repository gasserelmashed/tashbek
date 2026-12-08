import type { Metadata } from "next";
import { OnboardingFlow } from "@/components/onboarding-flow";
import { Container, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Join Tashbek", robots: { index: false } };

export default function OnboardingPage() {
  return (
    <>
      <PageHeader title="Create your profile" lead="Three steps. One account for every role you play — founder, builder, advisor, investor or program staff." />
      <Container className="py-8">
        <OnboardingFlow />
      </Container>
    </>
  );
}
