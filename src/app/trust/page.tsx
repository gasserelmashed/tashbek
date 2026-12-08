import type { Metadata } from "next";
import { Container, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Trust and verification", description: "What each verification badge on Tashbek means, and how we handle abuse." };

const TIERS = [
  ["0", "Email and phone", "No badge — the floor for every account"],
  ["1", "Government ID matched to the profile name", "Identity verified"],
  ["2", "Company registration number checked against the registry", "Company verified, with jurisdiction"],
  ["3", "Employment or education history, by document or integration", "History verified, per claim"],
  ["4", "Completed collaborations confirmed by the counterparty", "Track record, with count"],
];

const CONTROLS = [
  ["Fake founders harvesting free work", "Company verification before posting equity roles; new accounts limited in posting volume"],
  ["Investor impersonation", "Pre-built profiles are claimable only with a domain-matched work email plus manual review"],
  ["Recruiters sourcing for free", "Intro credits; equity roles can't be converted to salaried roles after publishing"],
  ["Idea theft", "Staged disclosure, confidentiality acknowledgement, and access logs the founder can see"],
  ["Ghosting", "Published response rates, requests that expire after 7 days, mandatory decline reasons"],
  ["Scraping", "Public profiles show no contact details; rate limiting on directory pages"],
];

export default function TrustPage() {
  return (
    <>
      <PageHeader eyebrow="Trust" title="Trust and verification" lead="Every badge says exactly what was checked, and never more. Track record can't be self-declared — it only comes from confirmed collaborations." />
      <Container className="grid gap-10 py-10 lg:grid-cols-2">
        <section>
          <h2 className="font-semibold">Verification tiers</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="text-xs text-muted"><tr><th className="py-1 text-start font-medium">Tier</th><th className="py-1 text-start font-medium">What is checked</th><th className="py-1 text-start font-medium">Shown as</th></tr></thead>
            <tbody className="divide-y divide-line">
              {TIERS.map(([t, w, s]) => <tr key={t}><td className="py-2 pe-3 font-semibold">{t}</td><td className="py-2 pe-3">{w}</td><td className="py-2 text-muted">{s}</td></tr>)}
            </tbody>
          </table>
        </section>
        <section>
          <h2 className="font-semibold">How we handle abuse</h2>
          <dl className="mt-3 divide-y divide-line text-sm">
            {CONTROLS.map(([v, c]) => <div key={v} className="py-2"><dt className="font-medium">{v}</dt><dd className="text-muted">{c}</dd></div>)}
          </dl>
          <p className="mt-4 text-sm text-muted">Reports go to a staffed moderation rota with a target response time and a documented appeals path.</p>
        </section>
      </Container>
    </>
  );
}
