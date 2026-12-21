import Link from "next/link";
import { getT, type Locale } from "@/lib/i18n";

export function AdminNav({ locale, current }: { locale: Locale; current: "home" | "opportunities" | "companies" | "matches" | "organizations" | "investors" | "talent" | "social" | "intros" }) {
  const t = getT(locale);
  const items = [
    { id: "home", href: "/admin", label: t("admin.nav_overview") },
    { id: "opportunities", href: "/admin/opportunities", label: t("admin.nav_opportunities") },
    { id: "organizations", href: "/admin/organizations", label: t("admin.nav_organizations") },
    { id: "companies", href: "/admin/companies", label: t("admin.nav_companies") },
    { id: "investors", href: "/admin/investors", label: t("admin.nav_investors") },
    { id: "talent", href: "/admin/talent", label: t("admin.nav_talent") },
    { id: "matches", href: "/admin/matches", label: t("admin.nav_matches") },
    { id: "social", href: "/admin/social", label: t("admin.nav_social") },
    { id: "intros", href: "/admin/intros", label: t("admin.nav_intros") },
  ] as const;
  return (
    <nav aria-label={t("admin.nav_label")} className="mb-6 flex flex-wrap gap-1 border-b border-line">
      {items.map((i) => (
        <Link key={i.id} href={`/${locale}${i.href}`} aria-current={current === i.id ? "page" : undefined}
          className={`-mb-px min-h-11 border-b-2 px-4 py-2 text-sm font-semibold ${current === i.id ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink"}`}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
