import { verifyOpen } from "@/lib/email/unsubscribe";
import { adminClient } from "@/lib/supabase/admin";
import { trackServer } from "@/lib/analytics-server";

// Digest open pixel. Records the first open only; always returns the 1x1 gif.
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

export async function GET(request: Request) {
  const url = new URL(request.url);
  const l = url.searchParams.get("l") ?? "";
  const t = url.searchParams.get("t") ?? "";
  if (/^[0-9a-f-]{36}$/i.test(l) && t && verifyOpen(l, t)) {
    const db = adminClient();
    const { data } = await db.from("email_log").update({ opened_at: new Date().toISOString(), status: "opened" })
      .eq("id", l).is("opened_at", null).select("user_id").maybeSingle();
    if (data?.user_id) await trackServer(data.user_id, "digest_opened");
  }
  return new Response(GIF, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store" } });
}
