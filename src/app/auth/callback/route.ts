import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { localeFromPath, safeNext } from "@/lib/auth/redirects";

// Where confirmation and magic links land (PKCE). The code can only be exchanged in the browser
// that asked for it. When the link is opened elsewhere (another browser, the mail app's webview),
// Supabase has still confirmed the email before redirecting here, so the honest message is
// "your email is confirmed, sign in", never a dead end.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const pref = request.cookies.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  const next = safeNext(url.searchParams.get("next"), `/${pref}/dashboard`);
  const locale = localeFromPath(next, pref);
  const loginWith = (q: string) => NextResponse.redirect(new URL(`/${locale}/login?${q}`, url.origin));

  const errorCode = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  if (errorCode) return loginWith(`notice=${errorCode === "otp_expired" ? "link_expired" : "link_invalid"}`);

  const code = url.searchParams.get("code");
  if (!code) return loginWith("notice=link_invalid");

  const response = NextResponse.redirect(new URL(next, url.origin));
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => response.cookies.set(name, value, options)),
    },
  });
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return loginWith("notice=confirmed_sign_in");
  return response;
}
