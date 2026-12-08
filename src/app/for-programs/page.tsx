import type { Metadata } from "next";
import { ButtonLink, Container, PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "For accelerators and incubators",
  description: "Run your intake on verified, structured founder profiles: custom forms, rubrics, reviewer conflict flags and funder reporting.",
};

const FEATURES = [
  ["Applications that pre-fill", "Founders apply with verified, structured profiles. Your custom questions sit on top — you never re-ask for the basics."],
  ["Multi-stage review", "Scoring rubrics, assigned reviewers, and automatic conflict-of-interest flags where a reviewer is connected to an applicant."],
  ["Cohort operations", "Milestones and mentor matching for accepted startups, in a workspace scoped to your program."],
  ["Funder reporting", "Export the report your funder or government partner asks for, from data you already collected."],
  ["Your data stays yours", "Cohort data carries your organization on every row and is isolated from the public graph unless you choose otherwise."],
  ["Applicant volume", "Your program is discoverable to every matching founder on the platform, and rejected applicants are routed to other programs that fit."],
];

export default function ForProgramsPage() {
  return (
    <>
      <PageHeader eyebrow="For programs" title="Run your next intake without five tools" lead="Forms, sheets and email, replaced by one console — with founders who arrive verified. Pricing by cohort size, not per seat." />
      <Container className="py-10">
        <ul className="grid gap-4 md:grid-cols-3">
          {FEATURES.map(([t, b]) => (
            <li key={t} className="rounded-lg border border-line p-5">
              <p className="font-semibold">{t}</p>
              <p className="mt-1 text-sm text-muted">{b}</p>
            </li>
          ))}
        </ul>
        <div className="mt-10 rounded-lg border border-line bg-surface p-6">
          <h2 className="text-lg font-semibold">Design-partner pilot</h2>
          <p className="mt-1 max-w-2xl text-muted">
            We run your next intake on the platform at no cost, in exchange for a case study. If something is missing, we run that part by hand while we build it.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <ButtonLink href="mailto:programs@example.com">Book a call</ButtonLink>
            <ButtonLink href="/p/nile-launchpad" variant="secondary">See a demo console</ButtonLink>
          </div>
        </div>
      </Container>
    </>
  );
}
