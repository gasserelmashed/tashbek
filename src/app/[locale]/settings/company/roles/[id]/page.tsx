import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCompany } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { ROLE_COLUMNS } from "@/lib/talent-data";
import type { EquityRole } from "@/lib/talent";
import { pageI18n } from "@/lib/page";
import { Container, PageHeader } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { RoleForm } from "@/components/talent/role-form";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("talent.roles.edit_title") };
}

export default async function EditRolePage({ params }: { params: Promise<{ id: string }> }) {
  const { locale, t } = await pageI18n();
  const viewer = await requireCompany(locale);
  const id = (await params).id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await (await serverClient()).from("equity_roles").select(ROLE_COLUMNS).eq("id", id).eq("company_id", viewer.company.id).maybeSingle();
  if (!data) notFound();
  return (
    <Container className="max-w-3xl space-y-6">
      <PageHeader title={t("talent.roles.edit_title")}
        actions={<Link href={`/${locale}/settings/company/roles`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("talent.roles.back")}</Link>} />
      <RoleForm initial={data as EquityRole} />
    </Container>
  );
}
