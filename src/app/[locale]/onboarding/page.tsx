import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { homePath } from "@/lib/auth/home";
import { serverClient } from "@/lib/supabase/server";
import { getSectors } from "@/lib/data";
import { countryOptions } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import Link from "next/link";
import { Alert, Container, PageHeader } from "@/components/ui/card";
import { CompanyForm } from "@/components/company/company-form";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("onboarding.title") };
}

export default async function OnboardingPage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireUser(locale, `/${locale}/onboarding`);
  // Only founders without a company fill this form; everyone else goes to their own home.
  const home = homePath(viewer);
  if (home !== "/onboarding") redirect(`/${locale}${home}`);
  const supabase = await serverClient();
  const [{ data: draft }, sectors] = await Promise.all([
    supabase.from("company_drafts").select("step,data").eq("owner_id", viewer.id).maybeSingle(),
    getSectors(),
  ]);
  return (
    <Container className="max-w-3xl">
      <PageHeader title={t("onboarding.title")} description={t("onboarding.description")} />
      {viewer.investor ? null : <Alert tone="info" className="mb-6">
        {t("investorAccount.onboarding_hint")}{" "}
        <Link href={`/${locale}/investor/profile`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("investorAccount.onboarding_cta")}</Link>
      </Alert>}
      <CompanyForm
        countries={countryOptions(locale)}
        mode="create"
        userId={viewer.id}
        sectors={sectors}
        initial={(draft?.data as Record<string, unknown> | undefined) ?? null}
        draftStep={draft?.step}
        defaultEmail={viewer.email}
      />
    </Container>
  );
}
