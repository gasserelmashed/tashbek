import { AuthShell, PanelPoints } from "@/components/auth/auth-shell";
import { ResetLinkExpired, ResetPasswordForm } from "@/components/auth/auth-forms";
import { pageI18n } from "@/lib/page";
import { serverClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("auth.reset_title") };
}

export default async function ResetPasswordPage() {
  const { t } = await pageI18n();
  // The reset link signs the visitor in for this one purpose; without that session, say so up front.
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  const hasSession = Boolean(data?.claims);
  return (
    <AuthShell brandName={t("brand.name")} secureNote={t("auth2.secure_note")} title={t("auth.reset_title")} description={hasSession ? t("auth.reset_description") : undefined}
      panel={<PanelPoints title={t("auth.reset_title")} points={[t("auth.password_hint")]} />}>
      {hasSession ? <ResetPasswordForm /> : <ResetLinkExpired />}
    </AuthShell>
  );
}
