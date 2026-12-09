import Link from "next/link";
import { getT, href, type Locale } from "@/lib/i18n";

export function Footer({ locale }: { locale: Locale }) {
  const t = getT(locale);
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted sm:px-6">
        <p>{t("footer.tagline")}</p>
        <nav aria-label={t("footer.label")} className="flex flex-wrap gap-4">
          <Link href={href(locale, "/opportunities")} className="hover:text-ink hover:underline">{t("nav.opportunities")}</Link>
          <Link href={href(locale, "/companies")} className="hover:text-ink hover:underline">{t("nav.companies")}</Link>
          <Link href={href(locale, "/privacy")} className="hover:text-ink hover:underline">{t("footer.privacy")}</Link>
          <Link href={href(locale, "/terms")} className="hover:text-ink hover:underline">{t("footer.terms")}</Link>
        </nav>
      </div>
    </footer>
  );
}
