import Link from "next/link";
import { AuthShell, PanelPoints } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/auth-forms";
import { pageI18n } from "@/lib/page";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("auth.signup_title") };
}

export default async function SignUpPage() {
  const { locale, t } = await pageI18n();
  return (
    <AuthShell
      brandName={t("brand.name")}
      secureNote={t("auth2.secure_note")}
      title={t("auth.signup_title")}
      description={t("auth.signup_description")}
      panel={
        <>
          <PanelPoints eyebrow={t("auth.for_founders")} title={t("auth.signup_aside_title")}
            points={[t("auth.signup_point_1"), t("auth.signup_point_2"), t("auth.signup_point_3")]} />
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
            <p className="font-semibold">{t("auth.organizer_title")}</p>
            <p className="mt-1 text-white/75">{t("auth.organizer_body")}</p>
            <Link href={`/${locale}/accelerators`} className="mt-2 inline-block font-semibold text-white underline underline-offset-4">{t("auth.organizer_cta")}</Link>
          </div>
        </>
      }
      footer={<>{t("auth.have_account")} <Link className="font-semibold text-primary underline-offset-4 hover:underline" href={`/${locale}/login`}>{t("auth.sign_in")}</Link></>}
    >
      <SignUpForm />
    </AuthShell>
  );
}
