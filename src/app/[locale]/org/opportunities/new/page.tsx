import Link from "next/link";
import { requireOrgMember } from "@/lib/auth/guards";
import { getSectors } from "@/lib/data";
import { countryOptions } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Container, PageHeader } from "@/components/ui/card";
import { OpportunityForm } from "@/components/admin/opportunity-form";

export default async function NewOrgProgramPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const { org } = await requireOrgMember(locale, one((await searchParams).org));
  const sectors = await getSectors();
  return (
    <Container className="max-w-4xl">
      <nav aria-label={t("common.breadcrumb")} className="hidden mb-2 text-sm">
        <Link href={`/${locale}/org`} className="text-primary hover:underline">{org.name}</Link>
      </nav>
      <PageHeader title={t("org.new_program")} description={t("org.new_description")} />
      <OpportunityForm mode="org" org={org} sectors={sectors} countries={countryOptions(locale)} initial={{ accepts_applications: true }} />
    </Container>
  );
}
