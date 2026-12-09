"use client";

import { NextIntlClientProvider } from "next-intl";
import { intlLocale, type Locale } from "@/lib/locale";
import type { Messages } from "@/lib/i18n";

export function IntlProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: React.ReactNode }) {
  return (
    <NextIntlClientProvider locale={intlLocale(locale)} messages={messages} timeZone="Africa/Cairo">
      {children}
    </NextIntlClientProvider>
  );
}
