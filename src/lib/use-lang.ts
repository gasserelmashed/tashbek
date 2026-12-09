"use client";

import { useLocale } from "next-intl";

/** The route language ("ar" | "en"). The intl locale itself carries -u-nu-latn for Western digits. */
export function useLang(): "ar" | "en" {
  return useLocale().startsWith("en") ? "en" : "ar";
}
