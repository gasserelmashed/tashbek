import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { href } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { introIdentities } from "@/lib/intro-identities";
import type { IntroSettings } from "@/lib/intros";
import { Card, Container, PageHeader } from "@/components/ui/card";
import { IntroSettingsForm } from "@/components/intros/settings-form";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("intros.settings_title"), robots: { index: false } };
}

/** Who you want to meet, your weekly ask, how many intros, email: all changeable any time. */
export default async function IntroSettingsPage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireUser(locale, href(locale, "/intros/settings"));
  const identities = introIdentities(viewer, t);
  if (!identities.length) redirect(href(locale, "/intros"));
  const supabase = await serverClient();
  const { data } = await supabase.from("intro_settings").select("*").eq("user_id", viewer.id).maybeSingle();
  return (
    <Container className="max-w-2xl">
      <PageHeader title={t("intros.settings_title")} description={t("intros.settings_description")} />
      <Card className="p-4">
        <IntroSettingsForm identities={identities} current={(data ?? null) as IntroSettings | null} firstTime={false} />
      </Card>
    </Container>
  );
}
