import { createTranslator } from "next-intl";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import { intlLocale } from "./locale";
import { COUNTRIES } from "./taxonomy";

export { intlLocale };

export const locales = ["ar", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ar";
export const messages = { ar, en } as const;
export type Messages = typeof ar;

export function isLocale(value: unknown): value is Locale {
  return value === "ar" || value === "en";
}

export function asLocale(value: unknown): Locale {
  return isLocale(value) ? value : defaultLocale;
}

export const dir = (locale: Locale) => (locale === "ar" ? "rtl" : "ltr");

/** Request-independent translator: safe in cached and static server components. */
export function getT(locale: Locale) {
  return createTranslator({ locale: intlLocale(locale), messages: messages[locale] as Messages, timeZone: "Africa/Cairo" });
}


/** Western Arabic numerals with Gregorian dates in both languages (the business convention). */
export function formatDate(locale: Locale, value: string | Date, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  const date = typeof value === "string" ? new Date(value.length === 10 ? `${value}T00:00:00Z` : value) : value;
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn-ca-gregory" : "en-GB", { timeZone: "Africa/Cairo", ...opts }).format(date);
}

export function formatNumber(locale: Locale, value: number) {
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB").format(value);
}

/** Names we set ourselves rather than take from the runtime's ICU data. */
const COUNTRY_NAME_OVERRIDES: Record<string, { ar: string; en: string }> = {
  PS: { ar: "فلسطين", en: "Palestine" },
};

export function countryName(locale: Locale, code: string | null | undefined) {
  if (!code) return "";
  const override = COUNTRY_NAME_OVERRIDES[code];
  if (override) return locale === "en" ? override.en : override.ar;
  try {
    return new Intl.DisplayNames([locale === "ar" ? "ar" : "en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Prefix an internal path with the locale. */
export function href(locale: Locale, path: string) {
  return `/${locale}${path === "/" ? "" : path}`;
}

export type CountryOption = { value: string; label: string };

/**
 * Country picker options, built on the server and passed to client forms as a prop. Node and the
 * browser ship different ICU data (e.g. "Palestinian Territories" vs "Palestine"), so building the
 * list in the browser would make the hydrated text differ from the server-rendered text.
 */
export function countryOptions(locale: Locale): CountryOption[] {
  return COUNTRIES.map((c) => ({ value: c, label: countryName(locale, c) })).sort((a, b) => a.label.localeCompare(b.label, locale));
}
