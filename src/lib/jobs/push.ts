import "server-only";
import { adminClient } from "../supabase/admin";
import { sendPush } from "../push/send";
import { pushLink } from "../push/link";

/** Send one in-app notification as a push to every app install of its owner. */
export async function pushNotification(notificationId: string) {
  const db = adminClient();
  const { data: n, error } = await db.from("notifications")
    .select("id, user_id, title_ar, body_ar, title_en, body_en, link")
    .eq("id", notificationId).maybeSingle();
  if (error) throw new Error(`notification: ${error.message}`);
  if (!n) return { skipped: "notification gone" };
  const { data: devices, error: dErr } = await db.from("push_devices").select("token, platform, locale").eq("user_id", n.user_id);
  if (dErr) throw new Error(`devices: ${dErr.message}`);

  const counts: Record<string, number> = { sent: 0, dead_token: 0, skipped: 0, failed: 0 };
  for (const d of devices ?? []) {
    const en = d.locale === "en" && n.title_en;
    const result = await sendPush(d.platform as "ios" | "android", d.token, {
      title: en ? n.title_en! : n.title_ar,
      body: en ? (n.body_en ?? n.body_ar) : n.body_ar,
      link: pushLink(n.link, d.locale === "en" ? "en" : "ar"),
    });
    counts[result]++;
    if (result === "dead_token") await db.from("push_devices").delete().eq("token", d.token);
  }
  // A failed send is not retried: the notification is still in the app, and a late push is noise.
  return counts;
}
