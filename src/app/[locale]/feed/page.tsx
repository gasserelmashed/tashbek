import Link from "next/link";
import { Flame, Newspaper, Search, UserRoundCheck } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { getOpenOpportunities, getSectors, todayCairo } from "@/lib/data";
import { href } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { cn } from "@/lib/cn";
import { POST_KINDS, SCOPES, type PostKind, type Scope } from "@/lib/social";
import { KindIcon } from "@/components/social/kind-icon";
import { composerData, getCommunities, getFeed, getIdentities, getSuggestions } from "@/lib/social-data";
import { Card, Container } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Composer } from "@/components/social/composer";
import { PostCard } from "@/components/social/post-card";
import { OpportunityCard } from "@/components/opportunities/opportunity-card";
import { mixFeed } from "@/lib/feed-mix";
import { myOpportunityMatches } from "@/lib/viewer-matches";
import { ClosingSoon, CommunitiesCard, WhoToFollow } from "@/components/social/sidebar";
import { IntroBanner } from "@/components/intros/intro-banner";
import { getIntroBanner } from "@/lib/intro-identities";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("social.feed_title"), description: t("social.feed_description") };
}

const SCOPE_ICON = { all: Newspaper, following: UserRoundCheck, top: Flame } as const;

/** The network: what startups, accelerators, investors and talent are sharing. */
export default async function FeedPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const sp = await searchParams;
  const viewer = await getViewer();
  const rawScope = one(sp.scope);
  const scope: Scope = (SCOPES as readonly string[]).includes(rawScope ?? "") ? (rawScope as Scope) : "all";
  const effectiveScope: Scope = scope === "following" && !viewer ? "all" : scope;
  const rawKind = one(sp.kind);
  const kind = (POST_KINDS as readonly string[]).includes(rawKind ?? "") ? (rawKind as PostKind) : null;
  const q = (one(sp.q) ?? "").trim().slice(0, 100) || null;
  const before = one(sp.before);
  const validBefore = before && !Number.isNaN(Date.parse(before)) ? before : null;

  const [posts, sectors, opps, today, communities, identities, suggestions, introBanner] = await Promise.all([
    getFeed({ scope: effectiveScope, kind, q, before: validBefore, limit: 20 }),
    getSectors(), getOpenOpportunities(), todayCairo(), getCommunities(),
    viewer ? getIdentities() : Promise.resolve([]),
    viewer ? getSuggestions(5) : Promise.resolve([]),
    viewer ? getIntroBanner(viewer) : Promise.resolve(null),
  ]);
  const composer = viewer && identities.length ? await composerData(locale, identities) : null;
  const feedPath = href(locale, "/feed");
  const loginHref = `${href(locale, "/login")}?next=${encodeURIComponent(feedPath)}`;
  const link = (over: Record<string, string | null>) => {
    const params = new URLSearchParams();
    const merged = { scope: scope === "all" ? null : scope, kind, q, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    const s = params.toString();
    return s ? `${feedPath}?${s}` : feedPath;
  };
  const last = posts[posts.length - 1];
  // Opportunities belong to the network: they show in the feed where they were published.
  const items = mixFeed(posts, opps, { scope: effectiveScope, kind, q, before: validBefore, fullPage: posts.length === 20 });
  const feedOpps = items.flatMap((i) => (i.type === "opportunity" ? [i.opp.id] : []));
  const fits = viewer?.company && feedOpps.length ? await myOpportunityMatches(viewer.company.id, feedOpps) : null;

  return (
    <Container className="max-w-6xl">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {/* Filters: scope and kind. A row of tabs on phones, a side list on wide screens. */}
        <aside className="min-w-0 space-y-3" aria-label={t("social.filters")}>
          <h1 className="sr-only">{t("social.feed_title")}</h1>
          <nav aria-label={t("social.scopes")} className="-mx-4 -mt-4 flex overflow-x-auto border-b border-line bg-surface px-2">
            {SCOPES.map((s) => {
              const Icon = SCOPE_ICON[s];
              const active = effectiveScope === s;
              return (
                <Link key={s} href={s === "following" && !viewer ? loginHref : link({ scope: s === "all" ? null : s, before: null })} aria-current={active ? "page" : undefined}
                  className={cn("relative inline-flex min-h-11 flex-1 shrink-0 items-center justify-center gap-1.5 px-3 text-[0.8125rem] transition-colors",
                    active ? "font-semibold text-ink" : "font-medium text-muted hover:text-ink")}>
                  <Icon className="size-4" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />{t(`social.scope.${s}`)}
                  {active ? <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-ink" aria-hidden="true" /> : null}
                </Link>
              );
            })}
          </nav>
          <form action={feedPath} role="search" className="relative">
            {scope !== "all" ? <input type="hidden" name="scope" value={scope} /> : null}
            <label htmlFor="feed-q" className="sr-only">{t("social.search")}</label>
            <Search className="pointer-events-none absolute start-3 top-3 size-4 text-muted" aria-hidden="true" />
            <input id="feed-q" name="q" defaultValue={q ?? ""} maxLength={100} placeholder={t("social.search_placeholder")}
              className="min-h-10 w-full rounded-lg border border-transparent bg-line/50 ps-9 pe-3 text-sm placeholder:text-muted focus:border-ink focus:bg-surface" />
          </form>
          <div>
                        <nav aria-label={t("social.kinds")} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              <Link href={link({ kind: null, before: null })} aria-current={!kind ? "page" : undefined}
                className={cn("inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors", !kind ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink")}>
                {t("social.all_kinds")}
              </Link>
              {POST_KINDS.map((k) => (
                <Link key={k} href={link({ kind: k, before: null })} aria-current={kind === k ? "page" : undefined}
                  className={cn("inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors", kind === k ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink")}>
                  <KindIcon kind={k} className="size-3.5" />{t(`social.kind_plural.${k}`)}
                </Link>
              ))}
            </nav>
          </div>
        </aside>

        <section className="app-bleed min-w-0 space-y-2" aria-label={t("social.posts")}>
          {introBanner && !validBefore && !q ? <IntroBanner locale={locale} t={t} pending={introBanner.pending} enabled={introBanner.enabled} /> : null}
          {viewer && composer ? (
            <Composer locale={locale} uid={viewer.id} identities={identities} roles={composer.roles} opportunities={composer.opportunities} sectors={composer.sectors} compact />
          ) : viewer ? (
            <Card className="space-y-2 p-4 text-sm">
              <p className="font-semibold">{t("social.no_identity_title")}</p>
              <p className="text-muted">{t("social.no_identity_body")}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link className={buttonVariants({ size: "sm" })} href={href(locale, "/onboarding")}>{t("social.become.company")}</Link>
                <Link className={buttonVariants({ size: "sm", variant: "secondary" })} href={href(locale, "/talent/profile")}>{t("social.become.talent")}</Link>
                <Link className={buttonVariants({ size: "sm", variant: "secondary" })} href={href(locale, "/investor/profile")}>{t("social.become.investor")}</Link>
              </div>
            </Card>
          ) : (
            <Card className="flex flex-wrap items-center justify-between gap-3 bg-primary-soft p-4">
              <div>
                <p className="font-bold">{t("social.join_title")}</p>
                <p className="text-sm text-muted">{t("social.join_body")}</p>
              </div>
              <div className="flex gap-2">
                <Link href={href(locale, "/signup")} className={buttonVariants({ size: "sm" })}>{t("social.join_cta")}</Link>
                <Link href={loginHref} className={buttonVariants({ size: "sm", variant: "secondary" })}>{t("social.sign_in")}</Link>
              </div>
            </Card>
          )}

          {q ? <p className="text-sm text-muted" role="status">{t("social.results_for", { q })} · <Link href={link({ q: null, before: null })} className="font-semibold text-primary hover:underline">{t("social.clear_search")}</Link></p> : null}

          {items.length ? items.map((i) => {
            if (i.type === "post") return <PostCard key={i.post.id} post={i.post} locale={locale} t={t} signedIn={Boolean(viewer)} sectors={sectors} />;
            const m = fits?.get(i.opp.id);
            const reason = m ? (locale === "en" ? m.ai_reason_en : m.ai_reason_ar) : null;
            return <OpportunityCard key={`opp:${i.opp.id}`} o={i.opp} locale={locale} today={today} inFeed fit={m?.ai_score && reason ? { score: m.ai_score, reason } : null} />;
          }) : (
            <Card className="space-y-2 px-6 py-10 text-center">
              <Newspaper className="mx-auto size-6 text-muted" strokeWidth={1.75} aria-hidden="true" />
              <p className="font-semibold">{effectiveScope === "following" ? t("social.empty_following_title") : t("social.empty_title")}</p>
              <p className="text-sm text-muted">{effectiveScope === "following" ? t("social.empty_following_body") : t("social.empty_body")}</p>
              {effectiveScope === "following" ? <Link href={href(locale, "/communities")} className={buttonVariants({ size: "sm" })}>{t("social.find_communities")}</Link> : null}
            </Card>
          )}
          {posts.length === 20 && last && effectiveScope !== "top" ? (
            <div className="text-center"><Link href={link({ before: last.created_at })} className={buttonVariants({ variant: "secondary" })}>{t("social.older")}</Link></div>
          ) : null}
        </section>

        <aside className="space-y-4" aria-label={t("social.sidebar")}>
          {viewer ? <WhoToFollow locale={locale} t={t} items={suggestions} loginHref={loginHref} /> : null}
          <CommunitiesCard locale={locale} t={t} items={communities} />
          <ClosingSoon locale={locale} t={t} items={opps} today={today} />
        </aside>
      </div>
    </Container>
  );
}
