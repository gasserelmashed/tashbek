import Link from "next/link";
import { OPP_TYPE, label } from "@/lib/taxonomy";
import type { Opportunity, Organization } from "@/lib/types";
import { TermsInline } from "./terms-block";
import { Avatar, Pill, VerificationBadge } from "./ui";

export function OpportunityCard({ opp, org }: { opp: Opportunity; org: Organization }) {
  return (
    <article className="group relative rounded-lg border border-line bg-white p-4 transition hover:border-muted/40">
      <div className="flex items-start gap-3">
        <Avatar name={org.name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Pill tone="accent">{label(OPP_TYPE, opp.type)}</Pill>
            <span className="font-medium text-ink">{org.name}</span>
            <VerificationBadge companyVerified={org.verified} />
            {opp.remoteOk && <Pill>Remote OK</Pill>}
          </div>
          <h3 className="mt-1.5 font-semibold leading-snug">
            <Link href={`/opportunities/${opp.id}`} className="after:absolute after:inset-0">
              {opp.title}
            </Link>
          </h3>
          <p className="mt-1 line-clamp-2 text-sm text-muted">{opp.summary}</p>
          <div className="mt-3 rounded-md bg-surface px-3 py-2">
            <TermsInline terms={opp.terms} />
          </div>
          <p className="mt-2 text-xs text-muted">
            {opp.applicants} applied · posted {opp.postedDaysAgo}d ago · closes in {opp.expiresInDays}d
          </p>
        </div>
      </div>
    </article>
  );
}
