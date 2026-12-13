import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/i18n";

/** Tabs between the basic company profile and the optional investor data. */
export function CompanyTabs({ locale, current, labels }: { locale: Locale; current: "profile" | "investors"; labels: { profile: string; investors: string; nav: string } }) {
  const tab = (key: "profile" | "investors", path: string, label: string) => (
    <Link href={`/${locale}${path}`} aria-current={current === key ? "page" : undefined}
      className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-semibold", current === key ? "border-primary text-primary-strong" : "border-transparent text-muted hover:text-ink")}>
      {label}
    </Link>
  );
  return (
    <nav aria-label={labels.nav} className="mb-6 flex gap-2 border-b border-line">
      {tab("profile", "/settings/company", labels.profile)}
      {tab("investors", "/settings/company/investors", labels.investors)}
    </nav>
  );
}
