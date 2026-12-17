import Link from "next/link";
import { notFound } from "next/navigation";
import { serverClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { getSectors } from "@/lib/data";
import { href } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { actorHref, actorName, isUuid, timeAgo, type PostComment } from "@/lib/social";
import { getFeed, getIdentities } from "@/lib/social-data";
import { Card, Container } from "@/components/ui/card";
import { PostCard } from "@/components/social/post-card";
import { Avatar } from "@/components/social/avatar";
import { CommentForm, EditPostForm } from "@/components/social/comments";
import { CommentDelete } from "@/components/social/interactive";

type Props = { params: Promise<{ id: string }>; searchParams: SearchParams };

export async function generateMetadata({ params }: Props) {
  const { t } = await pageI18n();
  const id = (await params).id;
  if (!isUuid(id)) return {};
  const [post] = await getFeed({ post: id, limit: 1 });
  if (!post) return {};
  const name = actorName(post.actor, t);
  return { title: `${name}: ${post.body.slice(0, 60)}`, description: post.body.slice(0, 160), openGraph: { type: "article" } };
}

/** One post with its comments. */
export default async function PostPage({ params, searchParams }: Props) {
  const { locale, t } = await pageI18n();
  const id = (await params).id;
  if (!isUuid(id)) notFound();
  const [[post], viewer, sectors, sp] = await Promise.all([getFeed({ post: id, limit: 1 }), getViewer(), getSectors(), searchParams]);
  if (!post) notFound();
  const supabase = await serverClient();
  const [{ data: rows }, identities] = await Promise.all([
    supabase.rpc("post_comments_of", { p_post: id }),
    viewer ? getIdentities() : Promise.resolve([]),
  ]);
  const comments = (rows ?? []) as PostComment[];
  const editing = one(sp.edit) === "1" && post.is_mine;
  const loginHref = `${href(locale, "/login")}?next=${encodeURIComponent(href(locale, `/posts/${id}`))}`;

  return (
    <Container className="max-w-2xl space-y-4">
      <nav aria-label={t("common.breadcrumb")} className="hidden text-sm">
        <Link href={href(locale, "/feed")} className="text-primary hover:underline">{t("social.feed_title")}</Link>
      </nav>
      {editing ? <EditPostForm locale={locale} id={post.id} body={post.body} link={post.link_url} /> : null}
      <PostCard post={post} locale={locale} t={t} signedIn={Boolean(viewer)} sectors={sectors} detail />

      <section id="comments" aria-labelledby="comments-title" className="space-y-3 scroll-mt-4">
        <h2 id="comments-title" className="text-lg font-bold">{t("social.comments_title", { count: comments.length })}</h2>
        {viewer ? (
          <Card className="p-4"><CommentForm locale={locale} postId={post.id} identities={identities} myName={viewer.email ?? "?"} /></Card>
        ) : (
          <Card className="p-4 text-sm">{t.rich("social.sign_in_to_comment", { link: (x) => <Link href={loginHref} className="font-semibold text-primary underline">{x}</Link> })}</Card>
        )}
        {comments.length ? (
          <ul className="space-y-3">
            {comments.map((c) => {
              const name = actorName(c.actor, t);
              const link = actorHref(locale, c.actor);
              return (
                <li key={c.id} className="flex gap-3">
                  <Avatar actor={c.actor} name={name} size={36} />
                  <div className="min-w-0 flex-1 rounded-2xl bg-surface px-4 py-2.5 ring-1 ring-line">
                    <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
                      {link ? <Link href={link} className="font-bold hover:underline">{name}</Link> : <span className="font-bold">{name}</span>}
                      <span className="text-xs text-muted">· {t(`social.actor_kind.${c.actor.kind}`)} · <time dateTime={c.created_at}>{timeAgo(locale, c.created_at)}</time></span>
                    </p>
                    <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed">{c.body}</p>
                    {c.can_delete ? <div className="mt-1 -ms-2"><CommentDelete id={c.id} postId={post.id} locale={locale} /></div> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-muted">{t("social.no_comments")}</p>}
      </section>
    </Container>
  );
}
