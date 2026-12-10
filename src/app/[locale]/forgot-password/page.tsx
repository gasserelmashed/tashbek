import { AuthShell, PanelPoints } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";
import { pageI18n } from "@/lib/page";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("auth.forgot_title") };
}

export default async function ForgotPasswordPage() {
  const { t } = await pageI18n();
  return (
    <AuthShell brandName={t("brand.name")} secureNote={t("auth2.secure_note")} title={t("auth.forgot_title")} description={t("auth.forgot_description")}
      panel={<PanelPoints title={t("auth.login_aside_title")} points={[t("auth2.reset_sent_body")]} />}>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
