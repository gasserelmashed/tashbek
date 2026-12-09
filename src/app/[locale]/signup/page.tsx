import Link from "next/link";
import { Check } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/auth-forms";
import { pageI18n } from "@/lib/page";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("auth.signup_title") };
}

export default async function SignUpPage() {
  const { locale, t } = await pageI18n();
  const points = [t("auth.signup_point_1"), t("auth.signup_point_2"), t("auth.signup_point_3")];
  return (
    <AuthShell
      title={t("auth.signup_title")}
      description={t("auth.signup_description")}
      aside={
        <div className="space-y-6">
          <div>
            <p className="text-sm font-semibold text-primary">{t("auth.for_founders")}</p>
            <h2 className="mt-1 text-xl font-bold">{t("auth.signup_aside_title")}</h2>
          </div>
          <ul className="space-y-3">
            {points.map((p) => (
              <li key={p} className="flex gap-3"><Check className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" /><span>{p}</span></li>
            ))}
          </ul>
          <div className="rounded-lg border border-line bg-surface p-4 text-sm">
            <p className="font-semibold">{t("auth.organizer_title")}</p>
            <p className="mt-1 text-muted">{t("auth.organizer_body")}</p>
          </div>
          <p className="text-sm">{t("auth.have_account")} <Link className="font-semibold text-primary underline" href={`/${locale}/login`}>{t("auth.sign_in")}</Link></p>
        </div>
      }
    >
      <SignUpForm />
    </AuthShell>
  );
}
