import Link from "next/link";
import { ChevronLeft, ChevronRight, Handshake } from "lucide-react";
import { href, type Locale, type getT } from "@/lib/i18n";
import { cn } from "@/lib/cn";

type T = ReturnType<typeof getT>;

/**
 * Weekly Tashbek at the top of the feed: intros waiting for an answer, or the invitation to turn
 * it on. Nothing when there is nothing to do.
 */
export function IntroBanner({ locale, t, pending, enabled }: { locale: Locale; t: T; pending: number; enabled: boolean }) {
  if (enabled && pending === 0) return null;
  const Chevron = locale === "ar" ? ChevronLeft : ChevronRight;
  const waiting = enabled && pending > 0;
  return (
    <Link href={href(locale, "/intros")}
      className={cn("flex items-center gap-3 rounded-[var(--radius-card)] border px-4 py-3 transition-opacity active:opacity-75",
        waiting ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink")}>
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", waiting ? "bg-white/10" : "border border-line")}>
        <Handshake className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{waiting ? t("intros.banner_pending", { count: pending }) : t("intros.banner_new")}</span>
        <span className={cn("block text-xs", waiting ? "text-white/70" : "text-muted")}>{waiting ? t("intros.banner_pending_body") : t("intros.banner_new_body")}</span>
      </span>
      <Chevron className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
    </Link>
  );
}
