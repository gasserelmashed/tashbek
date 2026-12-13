import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getSectors } from "@/lib/data";
import { countryOptions } from "@/lib/i18n";
import type { InvestorAccount } from "@/lib/investor-account";
import { pageI18n } from "@/lib/page";
import { Alert, Container, PageHeader } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { InvestorProfileForm } from "@/components/investor/investor-profile-form";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("investorAccount.profile.title") };
}

/** Create or edit the investor profile. New profiles wait for the platform team's review. */
export default async function InvestorProfilePage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireUser(locale, `/${locale}/investor/profile`);
  const supabase = await serverClient();
  const [{ data }, sectors] = await Promise.all([
    supabase.from("investor_profiles").select("*").eq("user_id", viewer.id).maybeSingle(),
    getSectors(),
  ]);
  const row = (data as InvestorAccount | null) ?? null;
  return (
    <Container className="max-w-3xl space-y-6">
      <PageHeader
        title={row ? t("investorAccount.profile.edit_title") : t("investorAccount.profile.title")}
        description={row ? t("investorAccount.profile.edit_description") : t("investorAccount.profile.description")}
        actions={row ? <Link href={`/${locale}/investor`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("investorAccount.profile.back")}</Link> : null}
      />
      {row?.status === "rejected" ? (
        <Alert tone="warning" title={t("investorAccount.status.rejected_title")}>
          {row.decision_note ? <span className="block whitespace-pre-line">{row.decision_note}</span> : null}
          <span className="block">{t("investorAccount.status.rejected_body")}</span>
        </Alert>
      ) : null}
      {viewer.company && !row ? <Alert tone="info">{t("investorAccount.profile.has_company")}</Alert> : null}
      <InvestorProfileForm initial={row} countries={countryOptions(locale)} sectors={sectors} defaultEmail={viewer.email} />
      <p className="text-sm text-muted">{t("investorAccount.profile.privacy")}</p>
    </Container>
  );
}
