import Link from "next/link";
import { Suspense } from "react";
import { Menu } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { needsCompanyForm } from "@/lib/auth/home";
import { getT, href, type Locale } from "@/lib/i18n";
import { signOut } from "@/lib/actions/auth";
import { LanguageSwitcher } from "./language-switcher";
import { BackButton } from "./back-button";
import { AnalyticsInit } from "../analytics-init";
import { buttonVariants } from "../ui/button";
import { cn } from "@/lib/cn";
import { Logo } from "../brand/logo";

function Brand({ locale }: { locale: Locale }) {
  const t = getT(locale);
  return (
    <Link href={href(locale, "/")} className="flex min-h-11 items-center rounded-lg" aria-label={t("brand.home_label")}>
      <Logo name={t("brand.name")} className="text-base [&_svg]:size-6" />
    </Link>
  );
}

export function HeaderFallback({ locale }: { locale: Locale }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
      <div className="flex h-12 items-center px-4"><Brand locale={locale} /></div>
    </header>
  );
}

const navLink = "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink transition-colors hover:bg-bg active:bg-bg";

export async function Header({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const viewer = await getViewer();
  const links: { href: string; label: string }[] = [
    { href: "/feed", label: t("nav.feed") },
    { href: "/intros", label: t("nav.intros") },
    { href: "/opportunities", label: t("nav.opportunities") },
    { href: "/companies", label: t("nav.companies") },
  ];
  if (viewer?.company) {
    links.unshift({ href: "/dashboard", label: t("nav.dashboard") });
    links.splice(4, 0, { href: "/matches", label: t("nav.matches") }, { href: "/saved", label: t("nav.saved") });
  }
  if (viewer?.organizations.length) links.push({ href: "/org", label: t("nav.accelerator") });
  links.push({ href: "/roles", label: t("nav.roles") });
  if (viewer?.talent) links.push({ href: "/talent", label: t("nav.talent") });
  if (viewer?.investor) links.push({ href: "/investor", label: t("nav.investor") });
  else if (!viewer) links.push({ href: "/investors", label: t("nav.for_investors") });
  if (viewer?.role === "operator") links.push({ href: "/admin", label: t("nav.admin") });

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
      <AnalyticsInit userId={viewer?.id} />
      <div className="flex h-12 items-center gap-1 px-4">
        <BackButton />
        <Brand locale={locale} />
        <div className="ms-auto flex items-center gap-1">
          <Suspense><LanguageSwitcher /></Suspense>
          {viewer ? null : <Link href={href(locale, "/signup")} className={buttonVariants({ size: "sm" })}>{t("nav.register_company")}</Link>}
          <details className="relative">
            <summary className={cn(navLink, "cursor-pointer list-none")} aria-label={t("nav.menu")}>
              <Menu className="size-5" aria-hidden="true" />
            </summary>
            <div className="absolute end-0 z-40 mt-2 max-h-[calc(100dvh-5rem)] w-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.18)]">
              <nav aria-label={t("nav.main")} className="flex flex-col">
                {links.map((l) => <Link key={l.href} href={href(locale, l.href)} className={navLink}>{l.label}</Link>)}
              </nav>
              <hr className="my-1 border-line" />
              <nav aria-label={t("footer.label")} className="flex flex-wrap gap-x-1 px-1 py-1 text-xs">
                <Link href={href(locale, "/communities")} className={cn(navLink, "min-h-9 px-2 text-xs font-medium text-muted")}>{t("social.communities")}</Link>
                <Link href={href(locale, "/accelerators")} className={cn(navLink, "min-h-9 px-2 text-xs font-medium text-muted")}>{t("footer.for_accelerators")}</Link>
                <Link href={href(locale, "/privacy")} className={cn(navLink, "min-h-9 px-2 text-xs font-medium text-muted")}>{t("footer.privacy")}</Link>
                <Link href={href(locale, "/terms")} className={cn(navLink, "min-h-9 px-2 text-xs font-medium text-muted")}>{t("footer.terms")}</Link>
              </nav>
              <hr className="my-1 border-line" />
              {viewer ? (
                <div className="flex flex-col">
                  <p className="truncate px-3 pb-1 pt-2 text-xs font-semibold text-muted">{viewer.company?.company_name ?? viewer.organizations[0]?.name ?? viewer.email}</p>
                  {viewer.company ? <Link className={navLink} href={href(locale, "/settings/company")}>{t("nav.company_profile")}</Link> : null}
                  {needsCompanyForm(viewer) ? <Link className={navLink} href={href(locale, "/onboarding")}>{t("nav.finish_onboarding")}</Link> : null}
                  {viewer.investor ? <Link className={navLink} href={href(locale, "/investor/profile")}>{t("nav.investor_profile")}</Link> : null}
                  {viewer.talent ? <Link className={navLink} href={href(locale, "/talent/profile")}>{t("nav.talent_profile")}</Link> : null}
                  {viewer.company ? <Link className={navLink} href={href(locale, "/settings/company/roles")}>{t("nav.company_roles")}</Link> : null}
                  <Link className={navLink} href={href(locale, "/settings/notifications")}>{t("nav.notification_settings")}</Link>
                  <Link className={navLink} href={href(locale, "/settings/account")}>{t("nav.account")}</Link>
                  <form action={signOut}>
                    <input type="hidden" name="locale" value={locale} />
                    <button type="submit" className={cn(navLink, "w-full text-danger")}>{t("nav.sign_out")}</button>
                  </form>
                </div>
              ) : (
                <div className="flex flex-col gap-1 p-1">
                  <Link href={href(locale, "/login")} className={navLink}>{t("nav.sign_in")}</Link>
                  <Link href={href(locale, "/signup")} className={buttonVariants({ size: "sm" })}>{t("nav.register_company")}</Link>
                </div>
              )}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
