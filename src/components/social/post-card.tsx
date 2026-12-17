import Link from "next/link";
import { CalendarDays, EyeOff, Globe, Lock, MapPin, Target, UsersRound } from "lucide-react";
import { formatDate, href, type Locale, type getT } from "@/lib/i18n";
import { sectorName } from "@/lib/data";
import { SITE_URL } from "@/lib/supabase/env";
import { cn } from "@/lib/cn";
import { KIND_EMOJI, actorHref, actorName, followTarget, postImageUrl, splitBody, timeAgo, type FeedPost } from "@/lib/social";
import type { Sector } from "@/lib/types";
import { Avatar, VerifiedMark } from "./avatar";
import { FollowButton, PollBox, PostMenu, ReactionBar } from "./interactive";

type T = ReturnType<typeof getT>;

// Monochrome chips: the big moments (launch, fundraising, hiring, win) are solid ink, the rest outlined.
const KIND_TONE: Partial<Record<FeedPost["kind"], string>> = {
  launch: "bg-ink text-white", milestone: "border border-line bg-surface text-ink", fundraising: "bg-ink text-white",
  hiring: "bg-ink text-white", win: "bg-ink text-white", ask: "border border-line bg-surface text-ink",
  event: "border border-line bg-surface text-ink", opportunity: "border border-line bg-surface text-ink",
};

/** The post's text, with links and #tags clickable and long text folded in the feed. */
function Body({ locale, text, clamp, more }: { locale: Locale; text: string; clamp: boolean; more: string }) {
  const parts = splitBody(text);
  const content = parts.map((p, i) =>
    p.type === "link" ? <a key={i} href={p.value} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-all text-primary underline" dir="ltr">{p.value.replace(/^https?:\/\//, "").slice(0, 60)}</a>
    : p.type === "tag" ? <Link key={i} href={`${href(locale, "/feed")}?q=${encodeURIComponent(`#${p.value}`)}`} className="font-semibold text-primary hover:underline">#{p.value}</Link>
    : <span key={i}>{p.value}</span>);
  if (!clamp || text.length < 420) return <p className="whitespace-pre-line break-words leading-relaxed">{content}</p>;
  return (
    <details className="group">
      <summary className="cursor-pointer list-none">
        <p className="line-clamp-5 whitespace-pre-line break-words text-[0.9375rem] leading-relaxed group-open:line-clamp-none">{content}</p>
        <span className="text-sm font-semibold text-primary group-open:hidden">{more}</span>
      </summary>
    </details>
  );
}

export function PostCard({ post, locale, t, signedIn, sectors, detail = false, showFollow = true }: {
  post: FeedPost; locale: Locale; t: T; signedIn: boolean; sectors: Sector[]; detail?: boolean; showFollow?: boolean;
}) {
  const a = post.actor;
  const name = actorName(a, t);
  const profile = actorHref(locale, a);
  const postPath = href(locale, `/posts/${post.id}`);
  const loginHref = `${href(locale, "/login")}?next=${encodeURIComponent(postPath)}`;
  const image = postImageUrl(post.image_path);
  const target = followTarget(a);
  const oppTitle = locale === "en" ? post.opportunity_title_en || post.opportunity_title_ar : post.opportunity_title_ar;
  const headline = a.kind === "team" ? t("social.team_headline") : a.headline;

  return (
    <article className={cn("rounded-[var(--radius-card)] border border-line bg-surface", post.hidden && "opacity-70")} aria-labelledby={`post-${post.id}-by`}>
      {post.hidden ? (
        <p className="flex items-center gap-2 rounded-t-[var(--radius-card)] bg-warning-soft px-4 py-2 text-sm text-warning">
          <EyeOff className="size-4" aria-hidden="true" />{t("social.hidden_notice")}
        </p>
      ) : null}
      <div className="space-y-2.5 p-3.5">
        <header className="flex items-start gap-3">
          {profile ? <Link href={profile} tabIndex={-1} aria-hidden="true"><Avatar actor={a} name={name} /></Link> : <Avatar actor={a} name={name} />}
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              {profile
                ? <Link id={`post-${post.id}-by`} href={profile} className="truncate font-bold text-ink hover:underline">{name}</Link>
                : <span id={`post-${post.id}-by`} className="truncate font-bold text-ink">{name}</span>}
              {a.verified ? <VerifiedMark label={t(`social.verified.${a.kind === "company" ? "company" : a.kind === "investor" ? "investor" : a.kind === "organization" ? "organization" : "team"}`)} /> : null}
              <span className="text-xs text-muted">· {t(`social.actor_kind.${a.kind}`)}</span>
            </p>
            {headline ? <p className="line-clamp-1 text-sm text-muted">{headline}</p> : null}
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
              <Link href={postPath} className="hover:underline"><time dateTime={post.created_at} title={formatDate(locale, post.created_at, { dateStyle: "medium", timeStyle: "short" })}>{timeAgo(locale, post.created_at)}</time></Link>
              {post.edited_at ? <span>· {t("social.edited")}</span> : null}
              <span aria-hidden="true">·</span>
              {post.visibility === "members"
                ? <span className="inline-flex items-center gap-0.5"><Lock className="size-3" aria-hidden="true" />{t("social.visibility.members")}</span>
                : <span className="inline-flex items-center gap-0.5"><Globe className="size-3" aria-hidden="true" />{t("social.visibility.public")}</span>}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {showFollow && target && !post.is_mine && !post.following ? (
              <FollowButton kind={target.kind} id={target.id} following={post.following} signedIn={signedIn} loginHref={loginHref} />
            ) : null}
            <PostMenu postId={post.id} isMine={post.is_mine} signedIn={signedIn} locale={locale} loginHref={loginHref}
              editHref={`${postPath}?edit=1`} postUrl={`${SITE_URL}${postPath}`} afterDelete={detail ? href(locale, "/feed") : undefined} />
          </div>
        </header>

        {post.kind !== "update" ? (
          <p><span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold", KIND_TONE[post.kind] ?? "bg-bg text-muted")}>
            <span aria-hidden="true">{KIND_EMOJI[post.kind]}</span>{t(`social.kind.${post.kind}`)}
          </span></p>
        ) : null}

        <Body locale={locale} text={post.body} clamp={!detail} more={t("social.read_more")} />

        {post.kind === "hiring" && post.role_id && post.role_title ? (
          <Link href={href(locale, `/roles/${post.role_id}`)} className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-soft px-3 py-2.5 text-sm hover:border-primary">
            <span><span className="block text-xs text-muted">{t("social.open_role")}</span><span className="font-bold">{post.role_title}</span></span>
            <span className="text-sm font-semibold text-primary">{t("social.see_role")}</span>
          </Link>
        ) : null}

        {post.kind === "opportunity" && post.opportunity_slug ? (
          <Link href={href(locale, `/opportunities/${encodeURIComponent(post.opportunity_slug)}`)} className="flex items-center gap-3 rounded-xl border border-line bg-bg px-3 py-2.5 text-sm hover:border-primary">
            <Target className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1"><span className="block text-xs text-muted">{t("social.opportunity_label")}</span><span className="line-clamp-2 font-bold">{oppTitle}</span></span>
            <span className="text-sm font-semibold text-primary">{t("social.see_opportunity")}</span>
          </Link>
        ) : null}

        {post.kind === "event" && post.event_at ? (
          <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-xl border border-line bg-bg px-3 py-2.5 text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold"><CalendarDays className="size-4 text-primary" aria-hidden="true" />
              {formatDate(locale, post.event_at, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</span>
            {post.event_place ? <span className="inline-flex items-center gap-1.5"><MapPin className="size-4 text-primary" aria-hidden="true" />{post.event_place}</span> : null}
          </div>
        ) : null}

        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- user pictures from storage, any aspect ratio
          <img src={image} alt={t("social.image_alt", { name })} loading="lazy" className="max-h-[22rem] w-full rounded-xl border border-line bg-bg object-contain" />
        ) : null}

        {post.link_url && !post.body.includes(post.link_url) ? (
          <a href={post.link_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="block truncate rounded-xl border border-line px-4 py-2.5 text-sm text-primary hover:bg-bg" dir="ltr">
            {post.link_url.replace(/^https?:\/\//, "")}
          </a>
        ) : null}

        {post.poll_options && post.poll_counts ? (
          <PollBox postId={post.id} options={post.poll_options} counts={post.poll_counts} myVote={post.my_vote} signedIn={signedIn} loginHref={loginHref} />
        ) : null}

        {post.sectors.length ? (
          <p className="flex flex-wrap gap-1.5">
            {post.sectors.map((s) => (
              <Link key={s} href={href(locale, `/communities/${encodeURIComponent(s)}`)} className="inline-flex items-center gap-1 rounded-full bg-bg px-2.5 py-0.5 text-xs font-semibold text-muted hover:text-primary">
                <UsersRound className="size-3" aria-hidden="true" />{sectorName(sectors, s, locale)}
              </Link>
            ))}
          </p>
        ) : null}

        <div className="border-t border-line pt-2">
          <ReactionBar postId={post.id} mine={post.my_reaction} counts={post.reactions} comments={post.comment_count}
            commentsHref={`${postPath}#comments`} loginHref={loginHref} signedIn={signedIn} shareUrl={`${SITE_URL}${postPath}`} shareTitle={name} />
        </div>
      </div>
    </article>
  );
}
