import Link from "next/link";
import { BadgeCheck, Handshake, Lock, Search } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { pageI18n } from "@/lib/page";
import { Card, Container } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("investorAccount.landing.meta_title"), description: t("investorAccount.landing.subtitle") };
}

/** Public page: what Tashbek offers investors and how getting verified works. */
export default async function InvestorsLandingPage() {
  const { locale, t } = await pageI18n();
  const viewer = await getViewer();
  const cta = viewer?.investor
    ? { href: `/${locale}/investor`, label: t("investorAccount.landing.cta_home") }
    : viewer
      ? { href: `/${locale}/investor/profile`, label: t("investorAccount.landing.cta_profile") }
      : { href: `/${locale}/signup?as=investor`, label: t("investorAccount.landing.cta_signup") };
  const benefits = [
    { icon: Search, title: t("investorAccount.landing.benefit_browse_title"), body: t("investorAccount.landing.benefit_browse_body") },
    { icon: Lock, title: t("investorAccount.landing.benefit_data_title"), body: t("investorAccount.landing.benefit_data_body") },
    { icon: Handshake, title: t("investorAccount.landing.benefit_contact_title"), body: t("investorAccount.landing.benefit_contact_body") },
  ];
  const steps = [t("investorAccount.landing.step_1"), t("investorAccount.landing.step_2"), t("investorAccount.landing.step_3")];
  return (
    <Container className="space-y-10 py-8">
      <section className="space-y-4 text-center">
        <p className="text-sm font-semibold text-primary">{t("investorAccount.eyebrow")}</p>
        <h1 className="text-3xl font-bold sm:text-4xl">{t("investorAccount.landing.title")}</h1>
        <p className="mx-auto max-w-2xl text-lg text-muted">{t("investorAccount.landing.subtitle")}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={cta.href} className={buttonVariants({ size: "lg" })}>{cta.label}</Link>
          <Link href={`/${locale}/companies`} className={buttonVariants({ size: "lg", variant: "secondary" })}>{t("investorAccount.landing.browse")}</Link>
        </div>
        {viewer ? null : (
          <p className="text-sm text-muted">{t("investorAccount.landing.have_account")} <Link href={`/${locale}/login?next=/${locale}/investor/profile`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("auth.sign_in")}</Link></p>
        )}
      </section>
      <section className="grid gap-4 md:grid-cols-3">
        {benefits.map(({ icon: Icon, title, body }) => (
          <Card key={title} className="space-y-2">
            <Icon className="size-6 text-primary" aria-hidden="true" />
            <h2 className="font-bold">{title}</h2>
            <p className="text-sm text-muted">{body}</p>
          </Card>
        ))}
      </section>
      <section className="mx-auto max-w-2xl space-y-4">
        <h2 className="text-xl font-bold">{t("investorAccount.landing.how_title")}</h2>
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={s} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary-strong">{i + 1}</span>
              <span className="text-sm">{s}</span>
            </li>
          ))}
        </ol>
        <div className="flex gap-2 rounded-xl border border-line bg-bg p-4 text-sm text-muted">
          <BadgeCheck className="size-5 shrink-0 text-success" aria-hidden="true" />
          <p>{t("investorAccount.landing.no_money")}</p>
        </div>
      </section>
    </Container>
  );
}
