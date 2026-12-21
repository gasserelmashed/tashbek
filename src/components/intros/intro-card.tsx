import Link from "next/link";
import { Check, Handshake, MessageSquare, Quote, Target } from "lucide-react";
import { formatDate, href, type Locale, type getT } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { actorHref, actorName } from "@/lib/social";
import { introOpen, programSlug, reasonLines, type Intro } from "@/lib/intros";
import { Avatar, VerifiedMark } from "../social/avatar";
import { buttonVariants } from "../ui/button";
import { IntroAnswer, IntroFeedback, IntroMessage } from "./intro-actions";

type T = ReturnType<typeof getT>;

const STATE_TONE: Record<Intro["state"], string> = {
  new: "border-ink bg-ink text-white",
  matched: "border-ink bg-surface text-ink",
  waiting: "border-line bg-surface text-muted",
  passed: "border-line bg-surface text-muted",
  closed: "border-line bg-surface text-muted",
};

/** One introduction: who, why you two, and what you can do now. */
export function IntroCard({ intro, locale, t, sectorName }: {
  intro: Intro; locale: Locale; t: T; sectorName: (slug: string) => string;
}) {
  const tr = t as unknown as (key: string, values?: Record<string, string | number>) => string;
  const name = actorName(intro.other, t);
  const link = actorHref(locale, intro.other);
  const reasons = reasonLines(intro.reasons, { t: tr, locale, sectorName });
  const program = programSlug(intro.reasons);
  const open = introOpen(intro);
  const suggestion = t("intros.opener", { name, reason: reasons[0] ?? t("intros.opener_default_reason") });

  return (
    <article className="space-y-3 border-b border-line bg-surface px-4 py-4" aria-labelledby={`intro-${intro.id}`}>
      <div className="flex items-start gap-3">
        <Avatar actor={intro.other} name={name} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 id={`intro-${intro.id}`} className="truncate text-[0.9375rem] font-semibold">
              {link ? <Link href={link} className="hover:underline">{name}</Link> : name}
            </h3>
            {intro.other.verified && intro.other.kind !== "talent" ? <VerifiedMark label={t(`social.verified.${intro.other.kind === "organization" ? "organization" : intro.other.kind === "investor" ? "investor" : "company"}`)} /> : null}
          </div>
          <p className="text-xs text-muted">{t(`social.actor_kind.${intro.other.kind}`)}{intro.other.headline ? ` · ${intro.other.headline}` : ""}</p>
        </div>
        <span className={cn("shrink-0 rounded-md border px-2 py-0.5 text-[0.6875rem] font-semibold", STATE_TONE[intro.state])}>
          {t(`intros.state.${intro.state}`)}
        </span>
      </div>

      {intro.other_ask ? (
        <p className="flex gap-2 rounded-lg bg-bg px-3 py-2 text-[0.8125rem]">
          <Quote className="mt-0.5 size-3.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
          <span><span className="text-muted">{t("intros.their_ask")} </span>{intro.other_ask}</span>
        </p>
      ) : null}

      {reasons.length ? (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted">{t("intros.why")}</p>
          <ul className="space-y-1">
            {reasons.map((r) => (
              <li key={r} className="flex gap-2 text-[0.8125rem]">
                <Check className="mt-0.5 size-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />{r}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {intro.source === "team" ? (
        <p className="flex gap-2 text-[0.8125rem]">
          <Handshake className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span><span className="font-semibold">{t("intros.from_team")}</span>{intro.team_note ? ` ${intro.team_note}` : ""}</span>
        </p>
      ) : null}

      {program ? (
        <Link href={href(locale, `/opportunities/${encodeURIComponent(program)}`)} className="inline-flex min-h-9 items-center gap-1.5 text-[0.8125rem] font-semibold underline-offset-4 hover:underline">
          <Target className="size-3.5" strokeWidth={1.75} aria-hidden="true" />{t("intros.see_program")}
        </Link>
      ) : null}

      {intro.state === "matched" ? (
        <div className="space-y-3 border-t border-line pt-3">
          <p className="text-sm font-semibold">{t("intros.matched_title", { name })}</p>
          {intro.conversation_id ? (
            <Link href={href(locale, `/messages/${intro.conversation_id}`)} className={buttonVariants({ size: "sm", className: "w-full" })}>
              <MessageSquare className="size-4" aria-hidden="true" />{t("intros.open_conversation")}
            </Link>
          ) : (
            <IntroMessage id={intro.id} locale={locale} suggestion={suggestion} />
          )}
          <IntroFeedback id={intro.id} initial={intro.my_feedback} />
        </div>
      ) : (
        <IntroAnswer id={intro.id} state={intro.state} open={open} />
      )}

      {(intro.state === "new" || intro.state === "waiting") && open ? (
        <p className="text-xs text-muted">{t("intros.open_until", { date: formatDate(locale, intro.expires_at, { weekday: "long", day: "numeric", month: "long" }) })}</p>
      ) : null}
    </article>
  );
}
