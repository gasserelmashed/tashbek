import Link from "next/link";
import { getT, type Locale } from "@/lib/i18n";
import type { ApplicationStatus, Opportunity } from "@/lib/types";
import { Badge } from "../ui/card";

/** Draft / awaiting review / live / closed, as an accelerator sees its own programs. */
export function ProgramStatus({ locale, o }: { locale: Locale; o: Pick<Opportunity, "status" | "review_requested_at"> }) {
  const t = getT(locale);
  if (o.status === "draft" && o.review_requested_at) return <Badge tone="accent">{t("org.status_in_review")}</Badge>;
  if (o.status === "published") return <Badge tone="success">{t("org.status_live")}</Badge>;
  if (o.status === "closed") return <Badge tone="neutral">{t("enums.opportunity_status.closed")}</Badge>;
  return <Badge tone="warning">{t("enums.opportunity_status.draft")}</Badge>;
}

export function ApplicationBadge({ locale, status }: { locale: Locale; status: ApplicationStatus }) {
  const t = getT(locale);
  const tone = status === "accepted" ? "success" : status === "rejected" ? "neutral" : status === "shortlisted" ? "primary" : "warning";
  return <Badge tone={tone}>{t(`enums.application_status.${status}`)}</Badge>;
}

/** Switch between accelerators when an account belongs to more than one. */
export function OrgSwitcher({ locale, orgs, current, path = "/org" }: { locale: Locale; orgs: { id: string; name: string }[]; current: string; path?: string }) {
  if (orgs.length < 2) return null;
  const t = getT(locale);
  return (
    <nav aria-label={t("org.switch_label")} className="mb-4 flex flex-wrap gap-2 text-sm">
      {orgs.map((o) => (
        <Link key={o.id} href={`/${locale}${path}?org=${o.id}`} aria-current={o.id === current ? "page" : undefined}
          className={`rounded-full border px-3 py-1 font-semibold ${o.id === current ? "border-primary bg-primary-soft text-primary-strong" : "border-line text-muted hover:text-ink"}`}>
          {o.name}
        </Link>
      ))}
    </nav>
  );
}
