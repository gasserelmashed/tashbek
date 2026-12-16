import Link from "next/link";
import { CalendarClock, Sparkles, UsersRound } from "lucide-react";
import { href, type Locale, type getT } from "@/lib/i18n";
import { oppTitle } from "@/lib/data";
import { actorHref, actorName, type Community, type Suggestion } from "@/lib/social";
import type { Opportunity } from "@/lib/types";
import { Card } from "../ui/card";
import { Avatar, VerifiedMark } from "./avatar";
import { FollowButton } from "./interactive";

type T = ReturnType<typeof getT>;

export function WhoToFollow({ locale, t, items, loginHref }: { locale: Locale; t: T; items: Suggestion[]; loginHref: string }) {
  if (!items.length) return null;
  return (
    <Card className="space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-bold"><Sparkles className="size-4 text-primary" aria-hidden="true" />{t("social.who_to_follow")}</h2>
      <ul className="space-y-3">
        {items.map((s) => {
          const name = actorName(s.card, t);
          const link = actorHref(locale, s.card);
          return (
            <li key={`${s.target_kind}:${s.target_id}`} className="flex items-center gap-2.5">
              <Avatar actor={s.card} name={name} size={36} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-sm font-semibold">
                  {link ? <Link href={link} className="truncate hover:underline">{name}</Link> : <span className="truncate">{name}</span>}
                  {s.card.verified ? <VerifiedMark label={t("social.verified.generic")} /> : null}
                </p>
                <p className="truncate text-xs text-muted">{s.reason === "same_sector" ? t("social.reason.same_sector") : t(`social.actor_kind.${s.card.kind}`)}</p>
              </div>
              <FollowButton kind={s.target_kind} id={s.target_id} following={false} signedIn loginHref={loginHref} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function CommunitiesCard({ locale, t, items, limit = 6 }: { locale: Locale; t: T; items: Community[]; limit?: number }) {
  if (!items.length) return null;
  const top = [...items].sort((a, b) => Number(b.joined) - Number(a.joined) || b.posts_30d + b.members - (a.posts_30d + a.members)).slice(0, limit);
  return (
    <Card className="space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-bold"><UsersRound className="size-4 text-primary" aria-hidden="true" />{t("social.communities")}</h2>
      <ul className="space-y-1">
        {top.map((c) => (
          <li key={c.slug}>
            <Link href={href(locale, `/communities/${encodeURIComponent(c.slug)}`)} className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-bg">
              <span className="truncate font-medium">{locale === "ar" ? c.name_ar : c.name_en}</span>
              <span className="shrink-0 text-xs text-muted">{c.joined ? t("social.joined") : t("social.members_count", { count: c.members })}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href={href(locale, "/communities")} className="block text-sm font-semibold text-primary hover:underline">{t("social.all_communities")}</Link>
    </Card>
  );
}

export function ClosingSoon({ locale, t, items, today }: { locale: Locale; t: T; items: Opportunity[]; today: string }) {
  if (!items.length) return null;
  const day = 86_400_000;
  return (
    <Card className="space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-bold"><CalendarClock className="size-4 text-accent" aria-hidden="true" />{t("social.closing_soon")}</h2>
      <ul className="space-y-2">
        {items.slice(0, 4).map((o) => {
          const left = Math.max(0, Math.round((new Date(`${o.deadline}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / day));
          return (
            <li key={o.id}>
              <Link href={href(locale, `/opportunities/${encodeURIComponent(o.slug)}`)} className="block rounded-lg px-2 py-1.5 hover:bg-bg">
                <span className="line-clamp-2 text-sm font-medium">{oppTitle(o, locale)}</span>
                <span className="text-xs font-semibold text-accent">{left === 0 ? t("social.closes_today") : t("social.days_left", { count: left })}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href={href(locale, "/opportunities")} className="block text-sm font-semibold text-primary hover:underline">{t("social.all_opportunities")}</Link>
    </Card>
  );
}
