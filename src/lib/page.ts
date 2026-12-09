import { locale as rootLocale } from "next/root-params";
import { asLocale, getT } from "./i18n";

/** The current locale and its translator, for any server component under app/[locale]. */
export async function pageI18n() {
  const locale = asLocale(await rootLocale());
  return { locale, t: getT(locale) };
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
