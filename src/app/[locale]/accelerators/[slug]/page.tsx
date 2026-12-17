import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, Target } from "lucide-react";
import { serverClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { getOpenOpportunities, getSectors, oppTitle } from "@/lib/data";
import { countryName, formatDate, href } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { getFeed, getStats } from "@/lib/social-data";
import { Card, Container } from "@/components/ui/card";
import { Avatar, VerifiedMark } from "@/components/social/avatar";
import { FollowButton } from "@/components/social/interactive";
import { StartConversation } from "@/components/social/messages";
import { PostCard } from "@/components/social/post-card";

type Props = { params: Promise<{ slug: string }> };
type Org = { id: string; slug: string; name: string; kind: string | null; country: string | null; description: string | null; website: string | null; open_programs: number };

async function org(slug: string) {
  const supabase = await serverClient();
  const { data } = await supabase.rpc("organization_page", { p_slug: slug });
  return ((data ?? []) as Org[])[0] ?? null;
}

export async function generateMetadata({ params }: Props) {
  const o = await org(decodeURIComponent((await params).slug));
  return o ? { title: o.name, description: o.description ?? undefined } : {};
}

/** An accelerator's page on the network: what it does, its open programmes, its posts. */
export default async function AcceleratorPage({ params }: Props) {
  const { locale, t } = await pageI18n();
  const o = await org(decodeURIComponent((await params).slug));
  if (!o) notFound();
  const [viewer, sectors, posts, stats, opps] = await Promise.all([getViewer(), getSectors(), getFeed({ org: o.id, limit: 30 }), getStats("organization", o.id), getOpenOpportunities()]);
  const programs = opps.filter((x) => x.organization_id === o.id).slice(0, 6);
  const path = href(locale, `/accelerators/${encodeURIComponent(o.slug)}`);
  const loginHref = `${href(locale, "/login")}?next=${encodeURIComponent(path)}`;
  const member = viewer?.organizations.some((m) => m.id === o.id);
  const actor = { kind: "organization" as const, id: o.id, name: o.name };
  return (
    <Container className="max-w-4xl space-y-5">
      <nav aria-label={t("common.breadcrumb")} className="hidden text-sm">
        <Link href={href(locale, "/feed")} className="text-primary hover:underline">{t("social.feed_title")}</Link>
      </nav>
      <Card className="space-y-4">
        <div className="flex items-start gap-4">
          <Avatar actor={actor} name={o.name} size={72} />
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="flex items-center gap-1.5 text-2xl font-bold">{o.name}<VerifiedMark label={t("social.verified.organization")} /></h1>
            {o.kind ? <p className="text-sm font-semibold text-primary">{t(`enums.org_kind.${o.kind as "accelerator"}`)}</p> : null}
            {o.country ? <p className="flex items-center gap-1 text-sm text-muted"><MapPin className="size-4" aria-hidden="true" />{countryName(locale, o.country)}</p> : null}
            {o.website ? <a href={o.website} target="_blank" rel="noopener noreferrer nofollow" className="text-sm text-primary underline" dir="ltr">{o.website.replace(/^https?:\/\//, "")}</a> : null}
          </div>
        </div>
        {o.description ? <p className="whitespace-pre-line">{o.description}</p> : null}
        <p className="text-sm text-muted">{t("social.org_stats", { followers: stats.followers, posts: stats.posts, programs: o.open_programs })}</p>
        {!member ? (
          <div className="flex flex-wrap gap-2">
            <FollowButton kind="organization" id={o.id} following={stats.following} signedIn={Boolean(viewer)} loginHref={loginHref} size="md" />
            <StartConversation locale={locale} kind="organization" id={o.id} name={o.name} signedIn={Boolean(viewer)} loginHref={loginHref} />
          </div>
        ) : null}
      </Card>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_17rem]">
        <section aria-labelledby="posts-title" className="min-w-0 space-y-4">
          <h2 id="posts-title" className="text-lg font-bold">{t("social.posts")}</h2>
          {posts.length ? posts.map((p) => <PostCard key={p.id} post={p} locale={locale} t={t} signedIn={Boolean(viewer)} sectors={sectors} showFollow={false} />)
            : <p className="text-sm text-muted">{t("social.no_posts_yet")}</p>}
        </section>
        {programs.length ? (
          <aside>
            <Card className="space-y-3 p-4">
              <h2 className="flex items-center gap-2 font-bold"><Target className="size-4 text-primary" aria-hidden="true" />{t("social.open_programs")}</h2>
              <ul className="space-y-2">
                {programs.map((p) => (
                  <li key={p.id}><Link href={href(locale, `/opportunities/${encodeURIComponent(p.slug)}`)} className="block rounded-lg px-2 py-1.5 hover:bg-bg">
                    <span className="line-clamp-2 text-sm font-medium">{oppTitle(p, locale)}</span>
                    <span className="text-xs text-muted">{t("social.deadline", { date: formatDate(locale, p.deadline) })}</span>
                  </Link></li>
                ))}
              </ul>
            </Card>
          </aside>
        ) : null}
      </div>
    </Container>
  );
}
