import Link from "next/link";
import { requireCompany } from "@/lib/auth/guards";
import { getSectors } from "@/lib/data";
import { companyToValues } from "@/lib/company-values";
import { countryOptions } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { Container, PageHeader } from "@/components/ui/card";
import { CompanyForm } from "@/components/company/company-form";
import { CompanyTabs } from "@/components/company/company-tabs";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("settings.company.title") };
}

export default async function CompanySettingsPage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireCompany(locale);
  const sectors = await getSectors();
  return (
    <Container className="max-w-3xl">
      <PageHeader
        title={t("settings.company.title")}
        description={t("settings.company.description")}
        actions={viewer.company.is_public ? <Link href={`/${locale}/companies/${viewer.company.slug}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("settings.company.view_public")}</Link> : null}
      />
      <CompanyTabs locale={locale} current="profile" labels={{ profile: t("investor.tabs.profile"), investors: t("investor.tabs.investors"), roles: t("talent.roles.tab"), nav: t("investor.tabs.nav") }} />
      <CompanyForm mode="update" userId={viewer.id} sectors={sectors} countries={countryOptions(locale)} initial={companyToValues(viewer.company)} />
    </Container>
  );
}
