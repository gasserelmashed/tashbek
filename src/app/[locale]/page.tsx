import Link from "next/link";
import { Building2, Search, Sparkles } from "lucide-react";
import { getOpenOpportunities, todayCairo } from "@/lib/data";
import { formatNumber } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { buttonVariants } from "@/components/ui/button";
import { Card, Container } from "@/components/ui/card";
import { OpportunityCard } from "@/components/opportunities/opportunity-card";
import { BrandWeave } from "@/components/brand/logo";

export default async function HomePage() {
  const { locale, t } = await pageI18n();
  const open = await getOpenOpportunities();
  const today = await todayCairo();
  const soonest = open.slice(0, 3);
  const steps = [
    { icon: Building2, title: t("home.step1_title"), body: t("home.step1_body") },
    { icon: Sparkles, title: t("home.step2_title"), body: t("home.step2_body") },
    { icon: Search, title: t("home.step3_title"), body: t("home.step3_body") },
  ];
  return (
    <Container className="space-y-14">
      <section className="relative isolate overflow-hidden rounded-[2rem] bg-night px-6 py-10 text-white sm:px-10 sm:py-14">
        <BrandWeave className="absolute inset-y-0 end-0 -z-10 hidden h-full w-full text-white opacity-60 md:block lg:w-3/5" />
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
          <div className="space-y-5">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">
              <span className="size-2 rounded-full bg-spark" aria-hidden="true" />
              {t("home.live_count", { count: open.length, formatted: formatNumber(locale, open.length) })}
            </p>
            <h1 className="text-4xl font-bold leading-tight sm:text-5xl">{t("home.title")}</h1>
            <p className="max-w-xl text-lg text-white/80">{t("home.subtitle")}</p>
            <div className="flex flex-wrap gap-3">
              <Link href={`/${locale}/signup`} className={buttonVariants({ size: "lg", variant: "spark" })}>{t("home.cta_register")}</Link>
              <Link href={`/${locale}/opportunities`} className={buttonVariants({ size: "lg", variant: "inverse" })}>{t("home.cta_browse")}</Link>
            </div>
            <p className="text-sm text-white/70">{t("home.free_note")}</p>
          </div>
          <div className="space-y-4 rounded-2xl border border-white/10 bg-night/70 p-6 backdrop-blur-sm">
            <h2 className="font-bold">{t("home.how_title")}</h2>
            <ol className="space-y-4">
              {steps.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-spark text-ink" aria-hidden="true"><s.icon className="size-4" /></span>
                  <div>
                    <p className="font-semibold"><span className="sr-only">{i + 1}. </span>{s.title}</p>
                    <p className="text-sm text-white/75">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section aria-labelledby="closing-soon" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="closing-soon" className="text-2xl font-bold">{t("home.closing_soon")}</h2>
          <Link href={`/${locale}/opportunities`} className="font-semibold text-primary hover:underline">{t("home.see_all")}</Link>
        </div>
        {soonest.length ? (
          <div className="grid gap-4 md:grid-cols-3">
            {soonest.map((o) => <OpportunityCard key={o.id} o={o} locale={locale} today={today} />)}
          </div>
        ) : (
          <p className="text-muted">{t("opportunities.none_open")}</p>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="text-lg font-bold">{t("home.promise_title")}</h2>
          <p className="mt-2 text-muted">{t("home.promise_body")}</p>
        </Card>
        <Card>
          <h2 className="text-lg font-bold">{t("home.organizers_title")}</h2>
          <p className="mt-2 text-muted">{t("home.organizers_body")}</p>
          <Link href={`/${locale}/accelerators`} className={buttonVariants({ variant: "secondary", className: "mt-4" })}>{t("home.organizers_cta")}</Link>
        </Card>
      </section>
    </Container>
  );
}
