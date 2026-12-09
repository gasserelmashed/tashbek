import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getSectors } from "@/lib/data";
import { countryOptions } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { Container, PageHeader } from "@/components/ui/card";
import { CompanyForm } from "@/components/company/company-form";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("onboarding.title") };
}

export default async function OnboardingPage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireUser(locale, `/${locale}/onboarding`);
  if (viewer.company) redirect(`/${locale}/dashboard`);
  const supabase = await serverClient();
  const [{ data: draft }, sectors] = await Promise.all([
    supabase.from("company_drafts").select("step,data").eq("owner_id", viewer.id).maybeSingle(),
    getSectors(),
  ]);
  return (
    <Container className="max-w-3xl">
      <PageHeader title={t("onboarding.title")} description={t("onboarding.description")} />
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
