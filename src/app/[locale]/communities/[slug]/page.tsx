import Link from "next/link";
import { notFound } from "next/navigation";
import { UsersRound } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { getOpenOpportunities, getPublicCompanies, getSectors, todayCairo } from "@/lib/data";
import { mixFeed } from "@/lib/feed-mix";
import { OpportunityCard } from "@/components/opportunities/opportunity-card";
import { href } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { composerData, getCommunities, getFeed, getIdentities } from "@/lib/social-data";
import { Card, Container } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Composer } from "@/components/social/composer";
import { PostCard } from "@/components/social/post-card";
import { FollowButton } from "@/components/social/interactive";
import { CompanyLogo } from "@/components/companies/company-card";

type Props = { params: Promise<{ slug: string }>; searchParams: SearchParams };

export async function generateMetadata({ params }: Props) {
  const { locale, t } = await pageI18n();
  const slug = decodeURIComponent((await params).slug);
  const s = (await getSectors()).find((x) => x.slug === slug);
  return s ? { title: t("social.community_title", { name: locale === "ar" ? s.name_ar : s.name_en }) } : {};
}

/** A sector's community: its posts, its startups, and a button to join. */
export default async function CommunityPage({ params, searchParams }: Props) {
  const { locale, t } = await pageI18n();
  const slug = decodeURIComponent((await params).slug);
  const [sectors, communities, viewer, companies, sp] = await Promise.all([getSectors(), getCommunities(), getViewer(), getPublicCompanies(), searchParams]);
  const sector = sectors.find((s) => s.slug === slug);
  const community = communities.find((c) => c.slug === slug);
  if (!sector || !community) notFound();
  const before = one(sp.before);
  const validBefore = before && !Number.isNaN(Date.parse(before)) ? before : null;
  const [posts, identities, opps, today] = await Promise.all([
    getFeed({ sector: slug, before: validBefore, limit: 20 }),
    viewer ? getIdentities() : Promise.resolve([]),
    getOpenOpportunities(), todayCairo(),
  ]);
  // Open opportunities this sector can apply to show in the community's feed too.
  const sectorOpps = opps.filter((o) => !o.eligible_sectors || o.eligible_sectors.includes(slug));
  const items = mixFeed(posts, sectorOpps, { scope: "all", kind: null, q: null, before: validBefore, fullPage: posts.length === 20 });
  const composer = viewer && identities.length ? await composerData(locale, identities) : null;
  const name = locale === "ar" ? sector.name_ar : sector.name_en;
  const path = href(locale, `/communities/${encodeURIComponent(slug)}`);
  const loginHref = `${href(locale, "/login")}?next=${encodeURIComponent(path)}`;
  const members = companies.filter((c) => c.sectors.includes(slug)).slice(0, 8);
  const last = posts[posts.length - 1];

  return (
    <Container className="max-w-5xl space-y-6">
      <nav aria-label={t("common.breadcrumb")} className="hidden text-sm">
        <Link href={href(locale, "/communities")} className="text-primary hover:underline">{t("social.communities")}</Link>
      </nav>
      <header className="flex flex-wrap items-center gap-4 rounded-[var(--radius-card)] bg-night p-6 text-white">
        <span className="grid size-14 place-items-center rounded-2xl bg-white/10" aria-hidden="true"><UsersRound className="size-7" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold sm:text-2xl">{t("social.community_title", { name })}</h1>
          <p className="text-sm text-white/80">{t("social.community_stats", { members: community.members, companies: community.companies, posts: community.posts_30d })}</p>
        </div>
        <FollowButton kind="sector" id={slug} following={community.joined} signedIn={Boolean(viewer)} loginHref={loginHref} size="md" />
      </header>
      <div className="grid gap-4">
        <section className="app-bleed min-w-0 space-y-2" aria-label={t("social.posts")}>
          {viewer && composer ? (
            <Composer locale={locale} uid={viewer.id} identities={identities} roles={composer.roles} opportunities={composer.opportunities} sectors={composer.sectors} defaultSector={slug} compact />
          ) : null}
          {items.length ? items.map((i) => i.type === "post"
            ? <PostCard key={i.post.id} post={i.post} locale={locale} t={t} signedIn={Boolean(viewer)} sectors={sectors} />
            : <OpportunityCard key={`opp:${i.opp.id}`} o={i.opp} locale={locale} today={today} inFeed />) : (
            <Card className="space-y-2 px-6 py-10 text-center">
              <UsersRound className="mx-auto size-6 text-muted" strokeWidth={1.75} aria-hidden="true" />
              <p className="font-semibold">{t("social.community_empty_title")}</p>
              <p className="text-sm text-muted">{t("social.community_empty_body")}</p>
            </Card>
          )}
          {posts.length === 20 && last ? <div className="text-center"><Link href={`${path}?before=${encodeURIComponent(last.created_at)}`} className={buttonVariants({ variant: "secondary" })}>{t("social.older")}</Link></div> : null}
        </section>
        <aside className="space-y-4">
          {members.length ? (
            <Card className="space-y-3 p-4">
              <h2 className="font-bold">{t("social.community_startups")}</h2>
              <ul className="space-y-2">
                {members.map((c) => (
                  <li key={c.id}>
                    <Link href={href(locale, `/companies/${encodeURIComponent(c.slug)}`)} className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-bg">
                      <CompanyLogo name={c.company_name} url={c.logo_url} size={32} />
                      <span className="min-w-0"><span className="block truncate text-sm font-semibold">{c.company_name}</span><span className="block truncate text-xs text-muted">{c.one_liner}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </aside>
      </div>
    </Container>
  );
}
