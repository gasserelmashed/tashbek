import Link from "next/link";
import { requireCompany } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { countryOptions } from "@/lib/i18n";
import { investorToValues } from "@/lib/investor";
import { pageI18n } from "@/lib/page";
import { Container, PageHeader } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { CompanyTabs } from "@/components/company/company-tabs";
import { InvestorForm } from "@/components/company/investor-form";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("investor.title") };
}

export default async function InvestorDataPage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireCompany(locale);
  const supabase = await serverClient();
  const { data: row } = await supabase.from("company_investor_profiles").select("*").eq("company_id", viewer.company.id).maybeSingle();
  return (
    <Container className="max-w-4xl">
      <PageHeader
        title={t("investor.title")}
        description={t("investor.description")}
        actions={viewer.company.is_public ? <Link href={`/${locale}/companies/${viewer.company.slug}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("settings.company.view_public")}</Link> : null}
      />
      <CompanyTabs locale={locale} current="investors" labels={{ profile: t("investor.tabs.profile"), investors: t("investor.tabs.investors"), nav: t("investor.tabs.nav") }} />
      <InvestorForm initial={investorToValues(row as Record<string, unknown> | null)} countries={countryOptions(locale)} />
    </Container>
  );
}
