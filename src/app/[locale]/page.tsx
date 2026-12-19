import Link from "next/link";
import { Building2, ListFilter, Send } from "lucide-react";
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
    { icon: ListFilter, title: t("home.step2_title"), body: t("home.step2_body") },
    { icon: Send, title: t("home.step3_title"), body: t("home.step3_body") },
  ];
  return (
    <Container className="space-y-6">
      <section className="space-y-4 pt-2">
        <h1 className="text-[1.625rem] leading-tight">{t("home.title")}</h1>
        <p className="text-[0.9375rem] text-muted">{t("home.subtitle")}</p>
        <div className="grid grid-cols-2 gap-2">
          <Link href={`/${locale}/signup`} className={buttonVariants({ size: "lg" })}>{t("home.cta_register")}</Link>
          <Link href={`/${locale}/feed`} className={buttonVariants({ size: "lg", variant: "secondary" })}>{t("home.cta_browse")}</Link>
        </div>
        <p className="text-xs text-muted">
          {t("home.live_count", { count: open.length, formatted: formatNumber(locale, open.length) })} · {t("home.free_note")}
        </p>
      </section>

      <section aria-labelledby="how" className="space-y-3">
        <h2 id="how" className="text-base">{t("home.how_title")}</h2>
        <ol className="-mx-4 divide-y divide-line border-y border-line bg-surface">
          {steps.map((s, i) => (
            <li key={s.title} className="flex gap-3 p-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line text-ink" aria-hidden="true"><s.icon className="size-4" strokeWidth={1.75} /></span>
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
          <h2 id="closing-soon" className="text-base">{t("home.closing_soon")}</h2>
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
          <h2 className="font-bold">{t("home.organizers_title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("home.organizers_body")}</p>
          <Link href={`/${locale}/accelerators`} className={buttonVariants({ variant: "secondary", className: "mt-3 w-full" })}>{t("home.organizers_cta")}</Link>
        </Card>
      </section>
    </Container>
  );
}
