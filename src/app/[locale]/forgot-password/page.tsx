import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";
import { pageI18n } from "@/lib/page";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("auth.forgot_title") };
}

export default async function ForgotPasswordPage() {
  const { t } = await pageI18n();
  return (
    <AuthShell title={t("auth.forgot_title")} description={t("auth.forgot_description")}>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
