export type Locale = "ar" | "en";

/** Formatting locale: Arabic with Western (Latin) digits, the business convention. */
export const intlLocale = (locale: Locale) => (locale === "ar" ? "ar-EG-u-nu-latn" : "en");
