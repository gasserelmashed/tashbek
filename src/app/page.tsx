import Link from "next/link";
import { ButtonLink, Container, Pill } from "@/components/ui";
import { OpportunityCard } from "@/components/opportunity-card";
import { getOrg, opportunities, people, programs, startups } from "@/lib/seed";

const STEPS = [
  { n: 1, title: "Discover", body: "Opportunities with terms in the listing — equity range, vesting, cash and hours — not a conversation to have later.", release: "Live" },
  { n: 2, title: "Check compatibility", body: "Hours, runway, risk tolerance, decision rights and exit horizon, side by side before the first call.", release: "Live" },
  { n: 3, title: "Run a trial", body: "Two to four weeks, a defined deliverable and a no-obligation exit, before anyone signs.", release: "Next" },
  { n: 4, title: "Sign the agreement", body: "Jurisdiction-aware templates with vesting, cliff and forfeiture terms, plus e-signature.", release: "Next" },
  { n: 5, title: "Log contributions", body: "Milestones confirmed by the counterparty, so equity is earned against evidence and the record follows you.", release: "Later" },
];

export default function Home() {
  const featured = ["raseed-cto", "masarat-cto", "raseed-design"].map((id) => opportunities.find((o) => o.id === id)!);

  return (
    <>
      <section className="border-b border-line">
        <Container className="grid gap-10 py-14 sm:py-20 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <Pill tone="accent">Launching in Egypt · Arabic and English</Pill>
            <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              Build with people you can&apos;t pay yet.
            </h1>
            <p className="mt-4 max-w-xl text-lg text-muted">
              Tashbek is where startup partnerships are found, structured and tracked — from first contact to a signed agreement
              with vesting. Job boards stop at the introduction. We carry it through.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/onboarding">Create your profile</ButtonLink>
              <ButtonLink href="/opportunities" variant="secondary">
                Browse opportunities
              </ButtonLink>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 text-sm">
              <Stat k="Startups" v={startups.length} />
              <Stat k="Open roles" v={opportunities.length} />
              <Stat k="Builders" v={people.filter((p) => p.terms).length} />
            </dl>
          </div>
          <div className="space-y-3">
            {featured.map((o) => (
              <OpportunityCard key={o.id} opp={o} org={getOrg(o.orgSlug)!} />
            ))}
          </div>
        </Container>
      </section>

      <section id="how-it-works" className="border-b border-line bg-surface">
        <Container className="py-14">
          <h2 className="text-2xl font-semibold tracking-tight">Not &ldquo;match people&rdquo;. Structure the deal.</h2>
          <p className="mt-2 max-w-2xl text-muted">
            Matching alone is a commodity. What makes a stranger willing to discuss equity with another stranger is everything after
            the introduction.
          </p>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-lg border border-line bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-accent">0{s.n}</span>
                  <Pill tone={s.release === "Live" ? "accent" : "neutral"}>{s.release}</Pill>
                </div>
                <p className="mt-2 font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="border-b border-line">
        <Container className="grid gap-6 py-14 md:grid-cols-3">
          <Audience
            title="For founders"
            body="Post co-founder, contributor, revenue-share and advisor roles. Keep the detail private until you accept a request. Free until you are funded."
            href="/opportunities/new"
            cta="Post an opportunity"
          />
          <Audience
            title="For builders"
            body="Declare your hours, equity expectation and cash need once. We only show you roles that fit, with the reasons. Never pay to apply."
            href="/onboarding"
            cta="Set your terms"
          />
          <Audience
            title="For accelerators"
            body="Run intake on verified, structured profiles instead of free text: custom forms, rubrics, reviewer conflict flags and cohort reporting."
            href="/for-programs"
            cta={`See the program console`}
          />
        </Container>
      </section>

      <section className="border-b border-line bg-surface">
        <Container className="grid gap-8 py-14 lg:grid-cols-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Trust is a feature, not a policy page.</h2>
            <p className="mt-2 text-muted">Three things every listing and profile carries, because they are what strangers need to agree on ownership.</p>
          </div>
          <Principle title="Terms before conversation" body="A listing without equity range, vesting, cash and hours does not publish. A builder profile without availability and minimum terms cannot apply." />
          <Principle title="Verification you can read" body="One badge system that says exactly what was checked: identity, company registration, history, and track record from confirmed collaborations." />
          <div className="lg:col-start-2">
            <Principle title="Staged disclosure" body="Founders publish a public summary and release the detail only to accepted requests, with an access log they can see." />
          </div>
          <Principle title="Response accountability" body="Reply rates and median reply time on every profile. Requests expire after seven days and the intro credit comes back." />
        </Container>
      </section>

      <section>
        <Container className="flex flex-col items-start gap-4 py-14 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold">Running an intake this quarter?</h2>
            <p className="mt-1 text-muted">
              {programs.length} programs already list here. We run pilot intakes free for design partners.
            </p>
          </div>
          <div className="flex gap-3">
            <ButtonLink href="/programs" variant="secondary">
              Browse programs
            </ButtonLink>
            <ButtonLink href="/for-programs">Talk to us</ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}

function Stat({ k, v }: { k: string; v: number }) {
  return (
    <div>
      <dt className="text-muted">{k}</dt>
      <dd className="text-2xl font-semibold">{v}</dd>
    </div>
  );
}

function Audience({ title, body, href, cta }: { title: string; body: string; href: string; cta: string }) {
  return (
    <div className="flex flex-col rounded-lg border border-line p-5">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-2 flex-1 text-sm text-muted">{body}</p>
      <Link href={href} className="mt-4 text-sm font-medium text-accent hover:text-accent-strong">
        {cta} <span className="icon-directional inline-block">→</span>
      </Link>
    </div>
  );
}

function Principle({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-lg border border-line bg-white p-5">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{body}</p>
    </div>
  );
}
