import Link from "next/link";
import { ARCHETYPE, COUNTRY, SECTOR, STAGE, label } from "@/lib/taxonomy";
import type { Organization } from "@/lib/types";
import { Avatar, Pill, VerificationBadge } from "./ui";

export function StartupCard({ org }: { org: Organization }) {
  return (
    <article className="relative flex gap-3 rounded-lg border border-line bg-white p-4 transition hover:border-muted/40">
      <Avatar name={org.name} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">
            <Link href={`/startup/${org.slug}`} className="after:absolute after:inset-0">
              {org.name}
            </Link>
          </h3>
          <VerificationBadge companyVerified={org.verified} />
        </div>
        <p className="text-sm text-muted">{org.tagline}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {org.sector && <Pill>{label(SECTOR, org.sector)}</Pill>}
          {org.stage && <Pill>{label(STAGE, org.stage)}</Pill>}
          <Pill>
            {org.city}, {label(COUNTRY, org.country)}
          </Pill>
        </div>
        {org.needs && org.needs.length > 0 && (
          <p className="mt-2 text-xs text-muted">
            Needs: <span className="text-ink">{org.needs.map((n) => label(ARCHETYPE, n)).join(", ")}</span>
          </p>
        )}
      </div>
    </article>
  );
}
