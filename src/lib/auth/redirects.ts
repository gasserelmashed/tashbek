import { isLocale, type Locale } from "../i18n";

/** Only same-site paths, never protocol-relative or absolute URLs (open-redirect guard). */
export function safeNext(value: string | null | undefined, fallback: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}

export function localeFromPath(path: string, fallback: Locale = "ar"): Locale {
  const first = path.split("/")[1];
  return isLocale(first) ? first : fallback;
}
