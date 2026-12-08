import Link from "next/link";
import type { ReactNode } from "react";
import type { VerificationTier } from "@/lib/types";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-4 sm:px-6 ${className}`}>{children}</div>;
}

export function PageHeader({ eyebrow, title, lead, children }: { eyebrow?: string; title: string; lead?: string; children?: ReactNode }) {
  return (
    <div className="border-b border-line bg-surface">
      <Container className="py-8 sm:py-10">
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-wider text-accent">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {lead && <p className="mt-2 max-w-2xl text-muted">{lead}</p>}
        {children}
      </Container>
    </div>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  className = "",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  className?: string;
}) {
  const styles = {
    primary: "bg-accent text-white hover:bg-accent-strong",
    secondary: "border border-line bg-white text-ink hover:bg-surface",
    ghost: "text-ink hover:bg-surface",
  }[variant];
  return (
    <Link href={href} className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition ${styles} ${className}`}>
      {children}
    </Link>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "warn" }) {
  const styles = {
    neutral: "bg-surface text-muted border-line",
    accent: "bg-accent-soft text-accent-strong border-transparent",
    warn: "bg-warn-soft text-warn border-transparent",
  }[tone];
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${styles}`}>{children}</span>;
}

const TIER_TEXT: Record<VerificationTier, { label: string; detail: string } | null> = {
  0: null,
  1: { label: "Identity verified", detail: "Government ID matched to the profile name." },
  2: { label: "Company verified", detail: "Company registration number checked against the registry." },
  3: { label: "History verified", detail: "Employment or education history checked by document or integration." },
  4: { label: "Track record", detail: "Completed collaborations confirmed by the counterparty." },
};

/** One badge system, same shape and placement everywhere; never implies more than was checked. */
export function VerificationBadge({ tier, companyVerified }: { tier?: VerificationTier; companyVerified?: boolean }) {
  const t = companyVerified ? TIER_TEXT[2] : tier !== undefined ? TIER_TEXT[tier] : null;
  if (!t) return <span className="text-xs text-muted">Email & phone only</span>;
  return (
    <span title={t.detail} className="inline-flex items-center gap-1 text-xs font-medium text-accent-strong">
      <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 fill-current">
        <path d="M8 0l1.9 1.4 2.3-.2.7 2.2 2 1.2-.7 2.2.7 2.2-2 1.2-.7 2.2-2.3-.2L8 16l-1.9-1.4-2.3.2-.7-2.2-2-1.2.7-2.2L1.1 7l2-1.2.7-2.2 2.3.2L8 0zm-1 10.6l4.7-4.7-1-1L7 8.6 5.3 6.9l-1 1L7 10.6z" />
      </svg>
      {t.label}
    </span>
  );
}

/** Response accountability: published on every profile and apply card. */
export function ResponseRate({ rate, medianHours }: { rate: number; medianHours: number }) {
  const pct = Math.round(rate * 100);
  const tone = pct >= 85 ? "text-accent-strong" : pct >= 70 ? "text-ink" : "text-warn";
  return (
    <span className="text-xs text-muted">
      Replies to <span className={`font-semibold ${tone}`}>{pct}%</span> · median{" "}
      <span className="font-semibold text-ink">{medianHours < 24 ? `${medianHours}h` : `${Math.round(medianHours / 24)}d`}</span>
    </span>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: { href: string; label: string } }) {
  return (
    <div className="rounded-lg border border-dashed border-line p-8 text-center">
      <p className="font-medium">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{body}</p>
      {action && (
        <ButtonLink href={action.href} variant="secondary" className="mt-4">
          {action.label}
        </ButtonLink>
      )}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg border border-line bg-white ${className}`}>{children}</div>;
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const initials = name
    .replace(/^Dr\.\s*/, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  const s = { sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-16 text-lg" }[size];
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-md bg-surface font-semibold text-muted ring-1 ring-line ${s}`}>
      {initials}
    </span>
  );
}
