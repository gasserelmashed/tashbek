"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useLang } from "@/lib/use-lang";

/** Switches language and keeps the current page and query string. */
export function LanguageSwitcher() {
  const pathname = usePathname();
  const search = useSearchParams();
  const locale = useLang();
  const t = useTranslations("nav");
  const other = locale === "ar" ? "en" : "ar";
  const rest = pathname.replace(/^\/(ar|en)(?=\/|$)/, "");
  const qs = search.toString();
  return (
    <a
      href={`/${other}${rest}${qs ? `?${qs}` : ""}`}
      hrefLang={other}
      lang={other}
      className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-ink hover:bg-bg"
      aria-label={t("switch_language_label")}
    >
      {other === "en" ? "English" : "العربية"}
    </a>
  );
}
