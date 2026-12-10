import Link from "next/link";
import { AuthShell, PanelPoints } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/auth-forms";
import { Alert } from "@/components/ui/card";
import { one, pageI18n, type SearchParams } from "@/lib/page";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("auth.login_title") };
}

const NOTICES = ["confirmed_sign_in", "link_expired", "link_invalid"] as const;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const sp = await searchParams;
  const notice = one(sp.notice);
  const next = one(sp.next);
  const known = NOTICES.find((n) => n === notice);
  return (
    <AuthShell
      brandName={t("brand.name")}
      secureNote={t("auth2.secure_note")}
      title={t("auth.login_title")}
      description={t("auth.login_description")}
      panel={<PanelPoints title={t("auth.login_aside_title")} points={[t("auth.login_aside_body"), t("auth.signup_point_2")]} />}
      footer={<>{t("auth.no_account")} <Link className="font-semibold text-primary underline-offset-4 hover:underline" href={`/${locale}/signup`}>{t("auth.create_account")}</Link></>}
    >
      {known ? (
        <Alert tone={known === "confirmed_sign_in" ? "success" : "warning"} className="mb-5">{t(`auth.notices.${known}`)}</Alert>
      ) : null}
      <SignInForm next={next} />
    </AuthShell>
  );
}
