import Link from "next/link";
import { Suspense } from "react";
import { Bell, Menu, MessageSquare } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { needsCompanyForm } from "@/lib/auth/home";
import { serverClient } from "@/lib/supabase/server";
import { getT, href, type Locale } from "@/lib/i18n";
import { signOut } from "@/lib/actions/auth";
import { LanguageSwitcher } from "./language-switcher";
import { AnalyticsInit } from "../analytics-init";
import { buttonVariants } from "../ui/button";
import { cn } from "@/lib/cn";
import { Logo } from "../brand/logo";

function Brand({ locale }: { locale: Locale }) {
  const t = getT(locale);
  return (
    <Link href={href(locale, "/")} className="flex min-h-11 items-center rounded-lg" aria-label={t("brand.home_label")}>
      <Logo name={t("brand.name")} />
    </Link>
  );
}

export function HeaderFallback({ locale }: { locale: Locale }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-6"><Brand locale={locale} /></div>
    </header>
  );
}

const navLink = "inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-ink transition-colors hover:bg-primary-soft";

export async function Header({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const viewer = await getViewer();
  let unread = 0;
  let unreadMessages = 0;
  if (viewer) {
    const supabase = await serverClient();
    const [{ count }, { data: m }] = await Promise.all([
      supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", viewer.id).is("read_at", null),
      supabase.rpc("unread_message_count"),
    ]);
    unread = count ?? 0;
    unreadMessages = typeof m === "number" ? m : 0;
  }

  const links: { href: string; label: string }[] = [
    { href: "/feed", label: t("nav.feed") },
    { href: "/opportunities", label: t("nav.opportunities") },
    { href: "/companies", label: t("nav.companies") },
  ];
  if (viewer?.company) {
    links.unshift({ href: "/dashboard", label: t("nav.dashboard") });
    links.splice(3, 0, { href: "/matches", label: t("nav.matches") }, { href: "/saved", label: t("nav.saved") });
  }
  if (viewer?.organizations.length) links.push({ href: "/org", label: t("nav.accelerator") });
  links.push({ href: "/roles", label: t("nav.roles") });
  if (viewer?.talent) links.push({ href: "/talent", label: t("nav.talent") });
  if (viewer?.investor) links.push({ href: "/investor", label: t("nav.investor") });
  else if (!viewer) links.push({ href: "/investors", label: t("nav.for_investors") });
  if (viewer?.role === "operator") links.push({ href: "/admin", label: t("nav.admin") });

  const accountMenu = viewer ? (
    <details className="relative">
      <summary className={cn(navLink, "cursor-pointer list-none")} aria-label={t("nav.account_menu")}>
        <span className="max-w-40 truncate">{viewer.company?.company_name ?? viewer.organizations[0]?.name ?? viewer.email}</span>
      </summary>
      <div className="absolute end-0 z-40 mt-2 w-56 rounded-2xl border border-line bg-surface p-1.5 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)]">
        {viewer.company ? <Link className={cn(navLink, "w-full")} href={href(locale, "/settings/company")}>{t("nav.company_profile")}</Link> : null}
        {needsCompanyForm(viewer) ? <Link className={cn(navLink, "w-full")} href={href(locale, "/onboarding")}>{t("nav.finish_onboarding")}</Link> : null}
        {viewer.investor ? <Link className={cn(navLink, "w-full")} href={href(locale, "/investor/profile")}>{t("nav.investor_profile")}</Link> : null}
        {viewer.talent ? <Link className={cn(navLink, "w-full")} href={href(locale, "/talent/profile")}>{t("nav.talent_profile")}</Link> : null}
        {viewer.company ? <Link className={cn(navLink, "w-full")} href={href(locale, "/settings/company/roles")}>{t("nav.company_roles")}</Link> : null}
        <Link className={cn(navLink, "w-full")} href={href(locale, "/settings/notifications")}>{t("nav.notification_settings")}</Link>
        <Link className={cn(navLink, "w-full")} href={href(locale, "/settings/account")}>{t("nav.account")}</Link>
        <form action={signOut}>
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className={cn(navLink, "w-full text-danger")}>{t("nav.sign_out")}</button>
        </form>
      </div>
    </details>
  ) : null;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
      <AnalyticsInit userId={viewer?.id} />
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Brand locale={locale} />
        <nav aria-label={t("nav.main")} className="ms-4 hidden items-center gap-1 lg:flex">
          {links.map((l) => <Link key={l.href} href={href(locale, l.href)} className={navLink}>{l.label}</Link>)}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <Suspense><LanguageSwitcher /></Suspense>
          {viewer ? (
            <Link href={href(locale, "/messages")} className={cn(navLink, "relative hidden lg:inline-flex")} aria-label={unreadMessages ? t("nav.messages_unread", { count: unreadMessages }) : t("nav.messages")}>
              <MessageSquare className="size-5" aria-hidden="true" />
              {unreadMessages ? <span className="absolute end-1 top-1.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-bold text-white ring-2 ring-surface" aria-hidden="true">{unreadMessages > 9 ? "9+" : unreadMessages}</span> : null}
            </Link>
          ) : null}
          {viewer ? (
            <Link href={href(locale, "/notifications")} className={cn(navLink, "relative")} aria-label={unread ? t("nav.notifications_unread", { count: unread }) : t("nav.notifications")}>
              <Bell className="size-5" aria-hidden="true" />
              {unread ? <span className="absolute end-1 top-1.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-bold text-white ring-2 ring-surface" aria-hidden="true">{unread > 9 ? "9+" : unread}</span> : null}
            </Link>
          ) : null}
          <div className="hidden lg:block">
            {viewer ? accountMenu : (
              <div className="flex items-center gap-1">
                <Link href={href(locale, "/login")} className={navLink}>{t("nav.sign_in")}</Link>
                <Link href={href(locale, "/signup")} className={buttonVariants({ size: "sm" })}>{t("nav.register_company")}</Link>
              </div>
            )}
          </div>
          <details className="relative lg:hidden">
            <summary className={cn(navLink, "cursor-pointer list-none")} aria-label={t("nav.menu")}>
              <Menu className="size-5" aria-hidden="true" />
            </summary>
            <div className="absolute end-0 z-40 mt-2 w-64 rounded-2xl border border-line bg-surface p-1.5 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)]">
              <nav aria-label={t("nav.main")} className="flex flex-col">
                {links.map((l) => <Link key={l.href} href={href(locale, l.href)} className={navLink}>{l.label}</Link>)}
              </nav>
              <hr className="my-1 border-line" />
              {viewer ? (
                <div className="flex flex-col">
                  {viewer.company ? <Link className={navLink} href={href(locale, "/settings/company")}>{t("nav.company_profile")}</Link> : viewer.investor ? <Link className={navLink} href={href(locale, "/investor/profile")}>{t("nav.investor_profile")}</Link> : viewer.talent ? <Link className={navLink} href={href(locale, "/talent/profile")}>{t("nav.talent_profile")}</Link> : needsCompanyForm(viewer) ? <Link className={navLink} href={href(locale, "/onboarding")}>{t("nav.finish_onboarding")}</Link> : null}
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
