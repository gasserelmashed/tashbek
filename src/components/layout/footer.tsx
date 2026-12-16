import Link from "next/link";
import { getT, href, type Locale } from "@/lib/i18n";
import { Logo } from "../brand/logo";

const link = "inline-flex min-h-11 items-center hover:text-white hover:underline";

export function Footer({ locale }: { locale: Locale }) {
  const t = getT(locale);
  return (
    <footer className="bg-night text-sm text-white/75">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-8 sm:px-6">
        <div className="max-w-md space-y-2">
          <Logo name={t("brand.name")} tone="inverse" />
          <p>{t("footer.tagline")}</p>
        </div>
        <nav aria-label={t("footer.label")} className="flex flex-wrap gap-x-5">
          <Link href={href(locale, "/feed")} className={link}>{t("nav.feed")}</Link>
          <Link href={href(locale, "/communities")} className={link}>{t("social.communities")}</Link>
          <Link href={href(locale, "/opportunities")} className={link}>{t("nav.opportunities")}</Link>
          <Link href={href(locale, "/companies")} className={link}>{t("nav.companies")}</Link>
          <Link href={href(locale, "/accelerators")} className={link}>{t("footer.for_accelerators")}</Link>
          <Link href={href(locale, "/investors")} className={link}>{t("footer.for_investors")}</Link>
          <Link href={href(locale, "/roles")} className={link}>{t("footer.roles")}</Link>
          <Link href={href(locale, "/privacy")} className={link}>{t("footer.privacy")}</Link>
          <Link href={href(locale, "/terms")} className={link}>{t("footer.terms")}</Link>
        </nav>
      </div>
    </footer>
  );
}
