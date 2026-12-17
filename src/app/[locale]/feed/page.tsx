import Link from "next/link";
import { Flame, Newspaper, Search, UserRoundCheck } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { getOpenOpportunities, getSectors, todayCairo } from "@/lib/data";
import { href } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { cn } from "@/lib/cn";
import { POST_KINDS, SCOPES, KIND_EMOJI, type PostKind, type Scope } from "@/lib/social";
import { composerData, getCommunities, getFeed, getIdentities, getSuggestions } from "@/lib/social-data";
import { Card, Container } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Composer } from "@/components/social/composer";
import { PostCard } from "@/components/social/post-card";
import { ClosingSoon, CommunitiesCard, WhoToFollow } from "@/components/social/sidebar";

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

  const [posts, sectors, opps, today, communities, identities, suggestions] = await Promise.all([
    getFeed({ scope: effectiveScope, kind, q, before: validBefore, limit: 20 }),
    getSectors(), getOpenOpportunities(), todayCairo(), getCommunities(),
    viewer ? getIdentities() : Promise.resolve([]),
    viewer ? getSuggestions(5) : Promise.resolve([]),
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

  return (
    <Container className="max-w-6xl">
      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)_18rem]">
        {/* Filters: scope and kind. A row of tabs on phones, a side list on wide screens. */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start" aria-label={t("social.filters")}>
          <h1 className="text-2xl font-bold">{t("social.feed_title")}</h1>
          <nav aria-label={t("social.scopes")} className="-mx-1 flex gap-1 overflow-x-auto px-1 lg:flex-col">
            {SCOPES.map((s) => {
              const Icon = SCOPE_ICON[s];
              const active = effectiveScope === s;
              return (
                <Link key={s} href={s === "following" && !viewer ? loginHref : link({ scope: s === "all" ? null : s, before: null })} aria-current={active ? "page" : undefined}
                  className={cn("inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold",
                    active ? "bg-primary text-white" : "text-ink hover:bg-surface")}>
                  <Icon className="size-4" aria-hidden="true" />{t(`social.scope.${s}`)}
                </Link>
              );
            })}
          </nav>
          <form action={feedPath} role="search" className="relative">
            {scope !== "all" ? <input type="hidden" name="scope" value={scope} /> : null}
            <label htmlFor="feed-q" className="sr-only">{t("social.search")}</label>
            <Search className="pointer-events-none absolute start-3 top-3 size-4 text-muted" aria-hidden="true" />
            <input id="feed-q" name="q" defaultValue={q ?? ""} maxLength={100} placeholder={t("social.search_placeholder")}
              className="min-h-10 w-full rounded-xl border border-line bg-surface ps-9 pe-3 text-sm" />
          </form>
          <div>
            <p className="mb-1 hidden text-xs font-semibold text-muted lg:block">{t("social.kinds")}</p>
            <nav aria-label={t("social.kinds")} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:flex-col">
              <Link href={link({ kind: null, before: null })} aria-current={!kind ? "page" : undefined}
                className={cn("inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm lg:rounded-lg", !kind ? "bg-primary-soft font-semibold text-primary-strong" : "text-muted hover:bg-surface")}>
                {t("social.all_kinds")}
              </Link>
              {POST_KINDS.map((k) => (
                <Link key={k} href={link({ kind: k, before: null })} aria-current={kind === k ? "page" : undefined}
                  className={cn("inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm lg:rounded-lg", kind === k ? "bg-primary-soft font-semibold text-primary-strong" : "text-muted hover:bg-surface")}>
                  <span aria-hidden="true">{KIND_EMOJI[k]}</span>{t(`social.kind_plural.${k}`)}
                </Link>
              ))}
            </nav>
          </div>
        </aside>

        <section className="app-bleed min-w-0 space-y-2" aria-label={t("social.posts")}>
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

          {posts.length ? posts.map((p) => <PostCard key={p.id} post={p} locale={locale} t={t} signedIn={Boolean(viewer)} sectors={sectors} />) : (
            <Card className="space-y-2 p-8 text-center">
              <p className="text-3xl" aria-hidden="true">🌱</p>
              <p className="font-bold">{effectiveScope === "following" ? t("social.empty_following_title") : t("social.empty_title")}</p>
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
