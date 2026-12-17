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
    <Container className="space-y-6">
      <section className="relative isolate -mx-4 -mt-4 overflow-hidden bg-night px-5 pb-7 pt-8 text-white">
        <BrandWeave className="absolute inset-y-0 end-0 -z-10 h-full w-2/3 text-white opacity-25" />
        <div className="space-y-4">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
            <span className="size-2 rounded-full bg-spark" aria-hidden="true" />
            {t("home.live_count", { count: open.length, formatted: formatNumber(locale, open.length) })}
          </p>
          <h1 className="text-[1.75rem] font-bold leading-tight">{t("home.title")}</h1>
          <p className="text-white/80">{t("home.subtitle")}</p>
          <div className="grid gap-2">
            <Link href={`/${locale}/signup`} className={buttonVariants({ size: "lg", variant: "spark", className: "w-full" })}>{t("home.cta_register")}</Link>
            <Link href={`/${locale}/opportunities`} className={buttonVariants({ size: "lg", variant: "inverse", className: "w-full" })}>{t("home.cta_browse")}</Link>
          </div>
          <p className="text-center text-xs text-white/70">{t("home.free_note")}</p>
        </div>
      </section>

      <section aria-labelledby="how" className="space-y-3">
        <h2 id="how" className="text-lg font-bold">{t("home.how_title")}</h2>
        <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {steps.map((s, i) => (
            <li key={s.title} className="flex gap-3 p-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-white" aria-hidden="true"><s.icon className="size-4" /></span>
              <div>
                <p className="font-semibold"><span className="sr-only">{i + 1}. </span>{s.title}</p>
                <p className="text-sm text-muted">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="closing-soon" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="closing-soon" className="text-lg font-bold">{t("home.closing_soon")}</h2>
          <Link href={`/${locale}/opportunities`} className="inline-flex min-h-10 items-center text-sm font-semibold text-ink underline underline-offset-4">{t("home.see_all")}</Link>
        </div>
        {soonest.length ? (
          <div className="app-bleed grid gap-2">
            {soonest.map((o) => <OpportunityCard key={o.id} o={o} locale={locale} today={today} />)}
          </div>
        ) : (
          <p className="text-muted">{t("opportunities.none_open")}</p>
        )}
      </section>

      <section className="space-y-2">
        <Card>
          <h2 className="font-bold">{t("home.promise_title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("home.promise_body")}</p>
        </Card>
        <Card>
          <h2 className="font-bold">{t("home.organizers_title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("home.organizers_body")}</p>
          <Link href={`/${locale}/accelerators`} className={buttonVariants({ variant: "secondary", className: "mt-3 w-full" })}>{t("home.organizers_cta")}</Link>
        </Card>
      </section>
    </Container>
  );
}
