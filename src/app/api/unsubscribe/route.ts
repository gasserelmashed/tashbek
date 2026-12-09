import { NextResponse } from "next/server";
import { verifyUnsubscribe } from "@/lib/email/unsubscribe";
import { adminClient } from "@/lib/supabase/admin";
import { trackServer } from "@/lib/analytics-server";

// One-click unsubscribe (RFC 8058): the POST comes from the mail client, the GET from the footer link.
// Either way the founder is unsubscribed immediately, with no login and no confirmation step.

async function unsubscribe(url: URL) {
  const u = url.searchParams.get("u") ?? "";
  const t = url.searchParams.get("t") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(u) || !t || !verifyUnsubscribe(u, t)) return { ok: false, locale: "ar" };
  const db = adminClient();
  await db.rpc("worker_unsubscribe", { p_user: u });
  const { data } = await db.from("profiles").select("locale").eq("id", u).maybeSingle();
  await trackServer(u, "unsubscribed");
  return { ok: true, locale: data?.locale === "en" ? "en" : "ar" };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const { ok, locale } = await unsubscribe(url);
  return NextResponse.redirect(new URL(`/${locale}/unsubscribed${ok ? "" : "?invalid=1"}`, url), 303);
}

export async function POST(request: Request) {
  const { ok } = await unsubscribe(new URL(request.url));
  return new Response(null, { status: ok ? 200 : 400 });
}
