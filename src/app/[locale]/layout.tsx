import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { IBM_Plex_Sans_Arabic, Readex_Pro } from "next/font/google";
import { locale as rootLocale } from "next/root-params";
import { notFound } from "next/navigation";
import "../globals.css";
import { IntlProvider } from "@/components/intl-provider";
import { Header, HeaderFallback } from "@/components/layout/header";
import { AppTables } from "@/components/layout/app-tables";
import { PageSkeleton } from "@/components/ui/skeleton";
import { MobileTabs } from "@/components/layout/mobile-tabs";
import { NativeApp } from "@/components/native/native-app";
import { dir, getT, isLocale, messages } from "@/lib/i18n";
import { SITE_URL } from "@/lib/supabase/env";

const plex = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-plex", display: "swap" });
// Brand display face: headings and the wordmark.
const readex = Readex_Pro({ subsets: ["arabic", "latin"], weight: ["700"], variable: "--font-readex", display: "swap" });

export async function generateStaticParams() {
  return [{ locale: "ar" }, { locale: "en" }];
}

export async function generateMetadata(): Promise<Metadata> {
  const value = await rootLocale();
  const locale = isLocale(value) ? value : "ar";
  const t = getT(locale);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${t("brand.name")} · ${t("brand.tagline")}`, template: `%s · ${t("brand.name")}` },
    description: t("home.meta_description"),
    alternates: { languages: { ar: "/ar", en: "/en" } },
    openGraph: { siteName: t("brand.name"), locale: locale === "ar" ? "ar_EG" : "en_US", type: "website" },
  };
}

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1 };

export default async function LocaleLayout({ children }: { children: React.ReactNode }) {
  const value = await rootLocale();
  if (!isLocale(value)) notFound();
  const locale = value;
  const t = getT(locale);
  return (
    <html lang={locale} dir={dir(locale)} className={`${plex.variable} ${readex.variable}`}>
      <body>
        <IntlProvider locale={locale} messages={messages[locale]}>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow">
            {t("nav.skip_to_content")}
          </a>
          <Suspense fallback={<HeaderFallback locale={locale} />}>
            <Header locale={locale} />
          </Suspense>
          <main id="main" className="flex-1 pb-6 pt-4">
            <Suspense fallback={<PageSkeleton label={t("common.loading")} />}>{children}</Suspense>
          </main>
          <Suspense fallback={null}><AppTables /></Suspense>
          <Suspense fallback={null}><MobileTabs locale={locale} /></Suspense>
          <Suspense fallback={null}><NativeApp /></Suspense>
        </IntlProvider>
      </body>
    </html>
  );
}
