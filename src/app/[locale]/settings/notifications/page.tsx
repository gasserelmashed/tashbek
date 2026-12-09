import { requireUser } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { pageI18n } from "@/lib/page";
import { Container, PageHeader } from "@/components/ui/card";
import { NotificationForm, type NotificationPrefs } from "@/components/settings/notification-form";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("settings.notifications.title") };
}

export default async function NotificationSettingsPage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireUser(locale);
  const supabase = await serverClient();
  const { data } = await supabase.from("profiles")
    .select("notify_opportunity_matches,notify_company_matches,notify_deadline_reminders,notify_weekly_digest,email_cap_per_week,locale,marketing_unsubscribed_at")
    .eq("id", viewer.id).single();
  return (
    <Container className="max-w-2xl">
      <PageHeader title={t("settings.notifications.title")} description={t("settings.notifications.description")} />
      <NotificationForm prefs={data as NotificationPrefs} />
    </Container>
  );
}
