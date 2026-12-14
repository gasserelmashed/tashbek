import Link from "next/link";
import { requireCompany } from "@/lib/auth/guards";
import { pageI18n } from "@/lib/page";
import { Container, PageHeader } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { RoleForm } from "@/components/talent/role-form";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("talent.roles.new_title") };
}

export default async function NewRolePage() {
  const { locale, t } = await pageI18n();
  await requireCompany(locale);
  return (
    <Container className="max-w-3xl space-y-6">
      <PageHeader title={t("talent.roles.new_title")} description={t("talent.roles.new_description")}
        actions={<Link href={`/${locale}/settings/company/roles`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("talent.roles.back")}</Link>} />
      <RoleForm initial={null} />
    </Container>
  );
}
