import { createHmac, timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";

// Resend delivery webhook (Svix-signed). Feeds delivered/bounced/complained into email_log so the
// admin dashboard can show the bounce rate. Set RESEND_WEBHOOK_SECRET (whsec_...) to enable.

function verify(body: string, headers: Headers, secret: string) {
  const id = headers.get("svix-id");
  const ts = headers.get("svix-timestamp");
  const sig = headers.get("svix-signature");
  if (!id || !ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
  return sig.split(" ").some((part) => {
    const value = part.split(",")[1] ?? "";
    const a = Buffer.from(value);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

const STATUS: Record<string, string> = {
  "email.delivered": "delivered",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.opened": "opened",
};

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return new Response("webhook not configured", { status: 404 });
  const body = await request.text();
  if (!verify(body, request.headers, secret)) return new Response("bad signature", { status: 401 });
  const event = JSON.parse(body) as { type: string; data?: { email_id?: string } };
  const status = STATUS[event.type];
  if (status && event.data?.email_id) {
    const patch: Record<string, unknown> = { status };
    if (status === "opened") patch.opened_at = new Date().toISOString();
    await adminClient().from("email_log").update(patch).eq("provider_id", event.data.email_id);
  }
  return new Response("ok");
}
