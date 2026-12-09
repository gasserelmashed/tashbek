import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { signOut } from "@/lib/actions/auth";
import { pageI18n } from "@/lib/page";
import { Card, Container, PageHeader } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { DeleteAccountForm } from "@/components/settings/delete-account";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("settings.account.title") };
}

export default async function AccountSettingsPage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireUser(locale);
  return (
    <Container className="max-w-2xl space-y-6">
      <PageHeader title={t("settings.account.title")} />
      <Card className="space-y-3">
        <h2 className="font-bold">{t("settings.account.login_title")}</h2>
        <p className="text-sm">{t("settings.account.signed_in_as")} <span dir="ltr" className="font-semibold">{viewer.email}</span></p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/${locale}/reset-password`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("settings.account.change_password")}</Link>
          <form action={signOut}><input type="hidden" name="locale" value={locale} /><Button type="submit" variant="ghost" size="sm">{t("nav.sign_out")}</Button></form>
        </div>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-bold">{t("settings.account.export_title")}</h2>
        <p className="text-sm text-muted">{t("settings.account.export_body")}</p>
        <a href="/api/me/export" className={buttonVariants({ variant: "secondary", size: "sm" })} download>{t("settings.account.export_button")}</a>
      </Card>
      <Card className="space-y-3 border-danger/30">
        <h2 className="font-bold text-danger">{t("settings.account.delete_title")}</h2>
        <p className="text-sm">{t("settings.account.delete_body")}</p>
        <DeleteAccountForm />
      </Card>
    </Container>
  );
}
