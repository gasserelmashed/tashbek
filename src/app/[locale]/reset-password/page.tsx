import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { pageI18n } from "@/lib/page";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("auth.reset_title") };
}

export default async function ResetPasswordPage() {
  const { t } = await pageI18n();
  return (
    <AuthShell title={t("auth.reset_title")} description={t("auth.reset_description")}>
      <ResetPasswordForm />
    </AuthShell>
  );
}
