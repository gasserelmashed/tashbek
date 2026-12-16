import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { serverClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { getSectors } from "@/lib/data";
import { countryName, href } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { actorName, isUuid, type Actor } from "@/lib/social";
import { getFeed, getStats } from "@/lib/social-data";
import { Card, Container } from "@/components/ui/card";
import { Avatar, VerifiedMark } from "@/components/social/avatar";
import { FollowButton } from "@/components/social/interactive";
import { StartConversation } from "@/components/social/messages";
import { PostCard } from "@/components/social/post-card";

type Props = { params: Promise<{ id: string }> };

async function card(id: string) {
  const supabase = await serverClient();
  const { data } = await supabase.rpc("member_card", { p_user: id });
  return ((data ?? []) as { card: Actor; city: string | null; country: string | null }[])[0] ?? null;
}

export async function generateMetadata({ params }: Props) {
  const id = (await params).id;
  if (!isUuid(id)) return {};
  const { t } = await pageI18n();
  const c = await card(id);
  return c ? { title: actorName(c.card, t), description: c.card.headline ?? undefined } : {};
}

/** An investor's or a talent's public page: who they are and what they've shared. No contact details. */
export default async function MemberPage({ params }: Props) {
  const { locale, t } = await pageI18n();
  const id = (await params).id;
  if (!isUuid(id)) notFound();
  const [c, viewer, sectors] = await Promise.all([card(id), getViewer(), getSectors()]);
  if (!c) notFound();
  const [posts, stats] = await Promise.all([getFeed({ person: id, limit: 30 }), getStats("person", id)]);
  const name = actorName(c.card, t);
  const path = href(locale, `/members/${id}`);
  const loginHref = `${href(locale, "/login")}?next=${encodeURIComponent(path)}`;
  const isMe = viewer?.id === id;
  return (
    <Container className="max-w-2xl space-y-5">
      <Card className="space-y-4">
        <div className="flex items-start gap-4">
          <Avatar actor={c.card} name={name} size={72} />
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="flex items-center gap-1.5 text-2xl font-bold">{name}{c.card.verified ? <VerifiedMark label={t("social.verified.investor")} /> : null}</h1>
            <p className="text-sm font-semibold text-primary">{t(`social.actor_kind.${c.card.kind}`)}</p>
            {c.card.headline ? <p className="text-muted">{c.card.headline}</p> : null}
            {c.country ? <p className="flex items-center gap-1 text-sm text-muted"><MapPin className="size-4" aria-hidden="true" />{[c.city, countryName(locale, c.country)].filter(Boolean).join("، ")}</p> : null}
          </div>
        </div>
        <p className="text-sm text-muted">{t("social.profile_stats", { followers: stats.followers, posts: stats.posts })}</p>
        {!isMe ? (
          <div className="flex flex-wrap gap-2">
            <FollowButton kind="person" id={id} following={stats.following} signedIn={Boolean(viewer)} loginHref={loginHref} size="md" />
            <StartConversation locale={locale} kind="person" id={id} name={name} signedIn={Boolean(viewer)} loginHref={loginHref} />
          </div>
        ) : (
          <Link href={href(locale, c.card.kind === "investor" ? "/investor/profile" : "/talent/profile")} className="text-sm font-semibold text-primary hover:underline">{t("social.edit_profile")}</Link>
        )}
      </Card>
      <section aria-labelledby="posts-title" className="space-y-4">
        <h2 id="posts-title" className="text-lg font-bold">{t("social.posts")}</h2>
        {posts.map((p) => <PostCard key={p.id} post={p} locale={locale} t={t} signedIn={Boolean(viewer)} sectors={sectors} showFollow={false} />)}
      </section>
    </Container>
  );
}
