import { getViewer } from "@/lib/auth/session";
import { homePath } from "@/lib/auth/home";
import { serverClient } from "@/lib/supabase/server";
import { getT, href, type Locale } from "@/lib/i18n";
import { TabBar } from "./tab-bar";

/** The bottom tab bar for signed-in people on phones (and in the app): network, opportunities, messages, alerts, me. */
export async function MobileTabs({ locale }: { locale: Locale }) {
  const viewer = await getViewer();
  if (!viewer) return null;
  const t = getT(locale);
  const supabase = await serverClient();
  const [{ data: unreadMessages }, { count: unread }] = await Promise.all([
    supabase.rpc("unread_message_count"),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", viewer.id).is("read_at", null),
  ]);
  return (
    <TabBar
      label={t("nav.tabs")}
      tabs={[
        { href: href(locale, "/feed"), label: t("nav.feed"), icon: "feed" },
        { href: href(locale, "/opportunities"), label: t("nav.opportunities"), icon: "opportunities" },
        { href: href(locale, "/messages"), label: t("nav.messages"), icon: "messages", badge: typeof unreadMessages === "number" ? unreadMessages : 0 },
        { href: href(locale, "/notifications"), label: t("nav.notifications"), icon: "notifications", badge: unread ?? 0 },
        { href: href(locale, homePath(viewer)), label: t("nav.me"), icon: "me" },
      ]}
    />
  );
}
