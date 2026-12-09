import Link from "next/link";
import { Building2, Search, Sparkles } from "lucide-react";
import { getOpenOpportunities, todayCairo } from "@/lib/data";
import { formatNumber } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { buttonVariants } from "@/components/ui/button";
import { Card, Container } from "@/components/ui/card";
import { OpportunityCard } from "@/components/opportunities/opportunity-card";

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
      <section className="grid items-center gap-8 lg:grid-cols-2">
        <div className="space-y-5">
          <p className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold text-primary-strong">
            {t("home.live_count", { count: open.length, formatted: formatNumber(locale, open.length) })}
          </p>
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">{t("home.title")}</h1>
          <p className="text-lg text-muted">{t("home.subtitle")}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={`/${locale}/signup`} className={buttonVariants({ size: "lg" })}>{t("home.cta_register")}</Link>
            <Link href={`/${locale}/opportunities`} className={buttonVariants({ size: "lg", variant: "secondary" })}>{t("home.cta_browse")}</Link>
          </div>
          <p className="text-sm text-muted">{t("home.free_note")}</p>
        </div>
        <Card className="space-y-4 bg-primary-soft/40">
          <h2 className="font-bold">{t("home.how_title")}</h2>
          <ol className="space-y-4">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-white" aria-hidden="true"><s.icon className="size-4" /></span>
                <div>
                  <p className="font-semibold"><span className="sr-only">{i + 1}. </span>{s.title}</p>
                  <p className="text-sm text-muted">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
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
        </Card>
      </section>
    </Container>
  );
}
