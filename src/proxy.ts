import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// 1. Locale: every page lives under /ar or /en; anything else redirects (Arabic by default,
//    or the language the visitor last chose).
// 2. Session: refresh the Supabase auth cookies on every page request.
// 3. Gating: founder pages need a login, then a company; /admin needs the operator role;
//    /org (the accelerator dashboard) needs a login (membership is checked in the page).
//    An accelerator account without a company lands on /org instead of company onboarding, and an
//    investor account without a company lands on /investor. (/investors is the public landing page.)
//    Pages repeat these checks server-side; this only saves a round trip.

const LOCALES = ["ar", "en"];
const NEEDS_LOGIN = ["/dashboard", "/matches", "/saved", "/notifications", "/settings", "/onboarding", "/admin", "/org", "/investor"];
// /notifications only needs a login: investors and accelerator members get notifications too.
const NEEDS_COMPANY = ["/dashboard", "/matches", "/saved", "/settings/company"];
const AUTH_PAGES = ["/login", "/signup"];

const startsWith = (path: string, list: string[]) => list.some((p) => path === p || path.startsWith(`${p}/`));

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const first = pathname.split("/")[1];

  if (!LOCALES.includes(first)) {
    const pref = request.cookies.get("NEXT_LOCALE")?.value;
    const locale = pref && LOCALES.includes(pref) ? pref : "ar";
    return NextResponse.redirect(new URL(`/${locale}${pathname === "/" ? "" : pathname}${search}`, request.url));
  }
  const locale = first;
  const rest = pathname.slice(locale.length + 1) || "/";

  let response = NextResponse.next({ request });
  if (request.cookies.get("NEXT_LOCALE")?.value !== locale) {
    response.cookies.set("NEXT_LOCALE", locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        const localeCookie = response.cookies.get("NEXT_LOCALE");
        response = NextResponse.next({ request });
        if (localeCookie) response.cookies.set(localeCookie);
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub as string | undefined;

  const redirect = (to: string) => {
    const r = NextResponse.redirect(new URL(to, request.url));
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!uid && startsWith(rest, NEEDS_LOGIN)) {
    return redirect(`/${locale}/login?next=${encodeURIComponent(pathname + search)}`);
  }
  if (uid && (startsWith(rest, NEEDS_COMPANY) || startsWith(rest, AUTH_PAGES) || rest === "/onboarding" || startsWith(rest, ["/admin"]))) {
    // investor_profiles points at profiles twice (user_id and reviewed_by), so the embed names its
    // foreign key; without the hint the whole query fails and every account looks like a new founder.
    const { data: me, error } = await supabase.from("profiles").select("role, companies(id), organization_members!organization_members_user_id_fkey(organization_id), investor_profiles!investor_profiles_user_id_fkey(user_id)").eq("id", uid).maybeSingle();
    // If the lookup fails, let the page's own guards decide instead of redirecting on a wrong guess.
    if (error || !me) return response;
    const companies = me?.companies as unknown as { id: string }[] | { id: string } | null;
    const hasCompany = Array.isArray(companies) ? companies.length > 0 : Boolean(companies);
    const isOperator = me?.role === "operator";
    const isOrgMember = ((me?.organization_members as unknown as unknown[] | null) ?? []).length > 0;
    const inv = me?.investor_profiles as unknown as unknown[] | object | null;
    const isInvestor = Array.isArray(inv) ? inv.length > 0 : Boolean(inv);
    const noCompanyHome = isOperator ? "admin" : isOrgMember ? "org" : isInvestor ? "investor" : "onboarding";
    const home = isOperator && !hasCompany ? "admin" : hasCompany ? "dashboard" : noCompanyHome;
    if (startsWith(rest, ["/admin"]) && !isOperator) return redirect(`/${locale}/dashboard`);
    if (startsWith(rest, AUTH_PAGES)) return redirect(`/${locale}/${home}`);
    // The company form is only for founders: a company owner goes to the dashboard, and the platform
    // team, accelerator members and investors go to their own home.
    if (rest === "/onboarding" && home !== "onboarding") return redirect(`/${locale}/${home}`);
    if (startsWith(rest, NEEDS_COMPANY) && !hasCompany) return redirect(`/${locale}/${noCompanyHome}`);
  }
  return response;
}

export const config = {
  matcher: ["/((?!api|auth|_next|.*\\..*).*)"],
};
