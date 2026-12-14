import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getSectors } from "@/lib/data";
import { countryOptions } from "@/lib/i18n";
import type { TalentProfile } from "@/lib/talent";
import { pageI18n } from "@/lib/page";
import { Alert, Container, PageHeader } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { TalentProfileForm } from "@/components/talent/talent-profile-form";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("talent.profile.title") };
}

/** Create or edit the talent profile. It is live at once; the platform team can hide it if needed. */
export default async function TalentProfilePage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireUser(locale, `/${locale}/talent/profile`);
  const supabase = await serverClient();
  const [{ data }, sectors] = await Promise.all([
    supabase.from("talent_profiles").select("*").eq("user_id", viewer.id).maybeSingle(),
    getSectors(),
  ]);
  const row = (data as TalentProfile | null) ?? null;
  return (
    <Container className="max-w-3xl space-y-6">
      <PageHeader
        title={row ? t("talent.profile.edit_title") : t("talent.profile.title")}
        description={row ? t("talent.profile.edit_description") : t("talent.profile.description")}
        actions={row ? <Link href={`/${locale}/talent`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("talent.profile.back")}</Link> : null}
      />
      {row?.hidden_at ? <Alert tone="warning" title={t("talent.home.hidden_title")}>{t("talent.home.hidden_body")}</Alert> : null}
      {viewer.company && !row ? <Alert tone="info">{t("talent.profile.has_company")}</Alert> : null}
      <TalentProfileForm initial={row} countries={countryOptions(locale)} sectors={sectors} defaultEmail={viewer.email} />
      <p className="text-sm text-muted">{t("talent.profile.privacy")}</p>
    </Container>
  );
}
