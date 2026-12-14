import Link from "next/link";
import { AuthShell, PanelPoints } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/auth-forms";
import { one, pageI18n, type SearchParams } from "@/lib/page";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("auth.signup_title") };
}

export default async function SignUpPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const as = one((await searchParams).as);
  const investor = as === "investor";
  const talent = as === "talent";
  return (
    <AuthShell
      brandName={t("brand.name")}
      secureNote={t("auth2.secure_note")}
      title={investor ? t("investorAccount.signup_title") : talent ? t("talent.signup.title") : t("auth.signup_title")}
      description={investor ? t("investorAccount.signup_description") : talent ? t("talent.signup.description") : t("auth.signup_description")}
      panel={
        <>
          {investor ? (
            <PanelPoints eyebrow={t("investorAccount.eyebrow")} title={t("investorAccount.signup_aside_title")}
              points={[t("investorAccount.signup_point_1"), t("investorAccount.signup_point_2"), t("investorAccount.signup_point_3")]} />
          ) : talent ? (
            <PanelPoints eyebrow={t("talent.signup.eyebrow")} title={t("talent.signup.aside_title")}
              points={[t("talent.signup.point_1"), t("talent.signup.point_2"), t("talent.signup.point_3")]} />
          ) : (
            <PanelPoints eyebrow={t("auth.for_founders")} title={t("auth.signup_aside_title")}
              points={[t("auth.signup_point_1"), t("auth.signup_point_2"), t("auth.signup_point_3")]} />
          )}
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
            <p className="font-semibold">{t("auth.organizer_title")}</p>
            <p className="mt-1 text-white/75">{t("auth.organizer_body")}</p>
            <Link href={`/${locale}/accelerators`} className="mt-2 inline-block font-semibold text-white underline underline-offset-4">{t("auth.organizer_cta")}</Link>
          </div>
          {investor || talent ? null : (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
              <p className="font-semibold">{t("investorAccount.signup_switch_title")}</p>
              <Link href={`/${locale}/signup?as=investor`} className="mt-1 inline-block font-semibold text-white underline underline-offset-4">{t("investorAccount.signup_switch_cta")}</Link>
            </div>
          )}
          {talent ? null : (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
              <p className="font-semibold">{t("talent.signup.switch_title")}</p>
              <Link href={`/${locale}/signup?as=talent`} className="mt-1 inline-block font-semibold text-white underline underline-offset-4">{t("talent.signup.switch_cta")}</Link>
            </div>
          )}
        </>
      }
      footer={<>{t("auth.have_account")} <Link className="font-semibold text-primary underline-offset-4 hover:underline" href={investor ? `/${locale}/login?next=/${locale}/investor/profile` : talent ? `/${locale}/login?next=/${locale}/talent/profile` : `/${locale}/login`}>{t("auth.sign_in")}</Link></>}
    >
      <SignUpForm intent={investor ? "investor" : talent ? "talent" : undefined} />
    </AuthShell>
  );
}
