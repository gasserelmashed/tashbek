import Link from "next/link";
import { CalendarClock, MapPin, Target } from "lucide-react";
import { Badge, Card, Stars } from "../ui/card";
import { countryName, formatDate, getT, href, type Locale } from "@/lib/i18n";
import { oppTitle } from "@/lib/data";
import { daysBetween } from "@/lib/matching/filters";
import type { Opportunity } from "@/lib/types";

export type Fit = { score: number; reason: string } | null;

export function DeadlineText({ locale, deadline, today }: { locale: Locale; deadline: string; today: string }) {
  const t = getT(locale);
  const days = daysBetween(today, deadline);
  const urgent = days <= 7;
  return (
    <span className={`inline-flex items-center gap-1 ${urgent ? "font-semibold text-accent" : "text-muted"}`}>
      <CalendarClock className="size-4" aria-hidden="true" />
      {t("opportunities.deadline_on", { date: formatDate(locale, deadline) })}
      {" · "}
      {days < 0 ? t("opportunities.closed") : t("opportunities.days_left", { days })}
    </span>
  );
}

export function OpportunityCard({ o, locale, today, fit, inFeed = false }: { o: Opportunity; locale: Locale; today: string; fit?: Fit; inFeed?: boolean }) {
  const t = getT(locale);
  const place = o.location_type === "online" ? t("enums.location_type.online") : [o.location_city, countryName(locale, o.location_country)].filter(Boolean).join("، ");
  return (
    <Card className="flex h-full flex-col gap-3">
      {inFeed ? (
        <p className="-mt-1 flex items-center gap-2 text-xs text-muted">
          <span className="grid size-6 place-items-center rounded-md bg-ink text-white" aria-hidden="true"><Target className="size-3.5" /></span>
          <span className="font-semibold text-ink">{t("social.opportunity_in_feed")}</span>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="primary">{t(`enums.opportunity_type.${o.type}`)}</Badge>
        {o.cost_to_apply === "free" ? <Badge tone="success">{t("opportunities.free_to_apply")}</Badge> : <Badge tone="warning">{t("opportunities.paid_to_apply")}</Badge>}
        {o.takes_equity ? <Badge tone="accent">{t("opportunities.takes_equity")}</Badge> : null}
      </div>
      <h3 className="text-lg font-bold leading-snug">
        <Link href={href(locale, `/opportunities/${o.slug}`)} className="hover:text-primary hover:underline">{oppTitle(o, locale)}</Link>
      </h3>
      <p className="text-sm text-muted">{o.organizer_name}</p>
      {fit ? (
        <div className="rounded-lg bg-primary-soft p-3 text-sm">
          <div className="mb-1 flex items-center gap-2 font-semibold text-primary-strong">
            <Stars score={fit.score} label={t("matches.score_label", { score: fit.score })} />
            {t("opportunities.your_fit")}
          </div>
          <p>{fit.reason}</p>
        </div>
      ) : null}
      <div className="mt-auto flex flex-col gap-1 text-sm">
        <DeadlineText locale={locale} deadline={o.deadline} today={today} />
        <span className="inline-flex items-center gap-1 text-muted"><MapPin className="size-4" aria-hidden="true" />{place || t(`enums.location_type.${o.location_type}`)}</span>
      </div>
    </Card>
  );
}
