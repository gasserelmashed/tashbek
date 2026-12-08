import type { Metadata } from "next";
import { Avatar, Container, PageHeader, Pill, VerificationBadge } from "@/components/ui";
import { catalog } from "@/lib/data";
import { COUNTRY, SECTOR, STAGE, label } from "@/lib/taxonomy";

export const metadata: Metadata = {
  title: "Investors",
  description: "A directory of funds and angel groups investing in early-stage startups in Egypt and the Gulf.",
};

// V1 posture: investor profiles are directory entries. No round details, no offers, no commitments.
export default async function InvestorsPage() {
  const { investors } = await catalog();
  return (
    <>
      <PageHeader eyebrow="Directory" title="Investors" lead="Funds and angel groups active in the region. Profiles are pre-built from public sources and claimable by their owners." />
      <Container className="py-8">
        <ul className="grid gap-4 md:grid-cols-2">
          {investors.map((i) => (
            <li key={i.slug} className="rounded-lg border border-line p-4">
              <div className="flex items-start gap-3">
                <Avatar name={i.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{i.name}</p>
                    {i.claimed ? <VerificationBadge companyVerified={i.verified} /> : <Pill tone="warn">Unclaimed</Pill>}
                  </div>
                  <p className="text-sm text-muted">{i.tagline}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div><dt className="text-xs text-muted">Cheque size</dt><dd>{i.fund!.chequeSize}</dd></div>
                    <div><dt className="text-xs text-muted">Based in</dt><dd>{i.city}, {label(COUNTRY, i.country)}</dd></div>
                    <div className="col-span-2"><dt className="text-xs text-muted">Stages</dt><dd>{i.fund!.stages.map((s) => label(STAGE, s)).join(", ")}</dd></div>
                  </dl>
                  <div className="mt-2 flex flex-wrap gap-1">{i.fund!.sectors.map((s) => <Pill key={s}>{label(SECTOR, s)}</Pill>)}</div>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-2xl text-xs text-muted">
          Tashbek is a directory and introduction service. Nothing here is an offer of securities, and we take no fee on capital raised.
          Investor claims require a domain-matched work email and manual review.
        </p>
      </Container>
    </>
  );
}
