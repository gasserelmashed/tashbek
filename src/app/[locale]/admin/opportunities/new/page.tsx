import { requireOperator } from "@/lib/auth/guards";
import { getSectors } from "@/lib/data";
import { serverClient } from "@/lib/supabase/server";
import { countryOptions } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { Container, PageHeader } from "@/components/ui/card";
import { AdminNav } from "@/components/admin/admin-nav";
import { OpportunityForm } from "@/components/admin/opportunity-form";

export default async function NewOpportunityPage() {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const sectors = await getSectors();
  const { data: orgs } = await (await serverClient()).from("organizations").select("id,name").order("name");
  return (
    <Container className="max-w-4xl">
      <PageHeader title={t("admin.new_opportunity")} description={t("admin.new_description")} />
      <AdminNav locale={locale} current="opportunities" />
      <OpportunityForm sectors={sectors} countries={countryOptions(locale)} organizations={orgs ?? []} />
    </Container>
  );
}
