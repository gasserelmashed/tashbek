import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import { localeFromPath, safeNext } from "@/lib/auth/redirects";

// token_hash links (works in any browser). Used when the Supabase email templates point at
// {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=...
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const pref = request.cookies.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  const type = (url.searchParams.get("type") ?? "email") as EmailOtpType;
  const next = safeNext(url.searchParams.get("next"), type === "recovery" ? `/${pref}/reset-password` : `/${pref}/dashboard`);
  const locale = localeFromPath(next, pref);
  const tokenHash = url.searchParams.get("token_hash");
  if (!tokenHash) return NextResponse.redirect(new URL(`/${locale}/login?notice=link_invalid`, url.origin));

  const response = NextResponse.redirect(new URL(next, url.origin));
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => response.cookies.set(name, value, options)),
    },
  });
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return NextResponse.redirect(new URL(`/${locale}/login?notice=link_expired`, url.origin));
  return response;
}
