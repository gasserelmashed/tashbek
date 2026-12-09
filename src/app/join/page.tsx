import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignUpForm } from "@/components/auth-form";
import { Container } from "@/components/ui";
import { getViewer } from "@/lib/data";
import { SEGMENT, SEGMENTS, isSegment, type Segment } from "@/lib/segments";

export const metadata: Metadata = {
  title: "Join Tashbek",
  description: "Founders, builders, advisors, investors and programs: one account for every role you play.",
};

export default function JoinPage({ searchParams }: PageProps<"/join">) {
  return (
    <Suspense fallback={<Chooser />}>
      <Join searchParams={searchParams} />
    </Suspense>
  );
}

async function Join({ searchParams }: { searchParams: PageProps<"/join">["searchParams"] }) {
  const { as } = await searchParams;
  const viewer = await getViewer();
  if (viewer) redirect(isSegment(as) ? `/onboarding?as=${as}` : "/onboarding");
  if (!isSegment(as)) return <Chooser />;

  const s = SEGMENT[as];
  return (
    <Container className="grid gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_400px] lg:items-start">
      <div>
        <Link href="/join" className="text-sm text-muted hover:text-ink">
          <span className="icon-directional inline-block">←</span> Joining as {s.asName} · change
        </Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{s.headline}</h1>
        <p className="mt-3 max-w-xl text-lg text-muted">{s.lead}</p>
        <ul className="mt-6 space-y-2">
          {s.gets.map((g) => (
            <li key={g} className="flex gap-2">
              <span aria-hidden className="mt-0.5 text-accent">✓</span>
              <span>{g}</span>
            </li>
          ))}
        </ul>
        {s.availability && <p className="mt-6 max-w-xl rounded-md bg-surface p-3 text-sm text-muted">{s.availability}</p>}
        <p className="mt-6 text-sm text-muted">One account holds every role you play. You can add more later.</p>
      </div>
      <div>
        <h2 className="mb-3 font-semibold">Create your account</h2>
        <SignUpForm segment={s.id} cta={`Join as ${s.asName}`} />
      </div>
    </Container>
  );
}

function Chooser() {
  return (
    <Container className="py-12 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Join Tashbek</h1>
      <p className="mt-2 max-w-2xl text-lg text-muted">Who are you here as? We&apos;ll set things up for that, and you can add more roles later.</p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {SEGMENTS.filter((s) => s.id === "founder" || s.id === "builder").map((s) => <Choice key={s.id} s={s} large />)}
      </ul>
      <ul className="mt-4 grid gap-4 md:grid-cols-3">
        {SEGMENTS.filter((s) => s.id !== "founder" && s.id !== "builder").map((s) => <Choice key={s.id} s={s} />)}
      </ul>
      <p className="mt-8 text-sm text-muted">
        Already have an account? <Link href="/login" className="font-medium text-accent hover:underline">Sign in</Link>
      </p>
    </Container>
  );
}

function Choice({ s, large }: { s: Segment; large?: boolean }) {
  return (
    <li>
      <Link href={`/join?as=${s.id}`} className={`flex h-full flex-col rounded-lg border border-line p-5 transition hover:border-accent hover:bg-accent-soft/30 ${large ? "bg-surface" : ""}`}>
        <span className="text-xs font-semibold uppercase tracking-wider text-accent">{s.name}</span>
        <span className={`mt-1 font-semibold ${large ? "text-xl" : "text-lg"}`}>{s.prompt}</span>
        <span className="mt-1 flex-1 text-sm text-muted">{s.blurb}</span>
        <span className="mt-4 text-sm font-medium text-accent">
          Continue as {s.asName} <span className="icon-directional inline-block">→</span>
        </span>
      </Link>
    </li>
  );
}
