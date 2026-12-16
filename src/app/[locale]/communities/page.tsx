import Link from "next/link";
import { UsersRound } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { href } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { getCommunities } from "@/lib/social-data";
import { Card, Container, PageHeader } from "@/components/ui/card";
import { FollowButton } from "@/components/social/interactive";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("social.communities"), description: t("social.communities_description") };
}

/** One community per sector: join to see its posts in your feed. */
export default async function CommunitiesPage() {
  const { locale, t } = await pageI18n();
  const [items, viewer] = await Promise.all([getCommunities(), getViewer()]);
  const loginHref = `${href(locale, "/login")}?next=${encodeURIComponent(href(locale, "/communities"))}`;
  const sorted = [...items].sort((a, b) => Number(b.joined) - Number(a.joined) || (b.members + b.posts_30d + b.companies) - (a.members + a.posts_30d + a.companies));
  return (
    <Container className="max-w-5xl">
      <PageHeader title={t("social.communities")} description={t("social.communities_description")} />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((c) => {
          const name = locale === "ar" ? c.name_ar : c.name_en;
          return (
            <li key={c.slug}>
              <Card className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary" aria-hidden="true"><UsersRound className="size-5" /></span>
                  <div className="min-w-0">
                    <h2 className="font-bold"><Link href={href(locale, `/communities/${encodeURIComponent(c.slug)}`)} className="hover:underline">{name}</Link></h2>
                    <p className="text-xs text-muted">{t("social.community_stats", { members: c.members, companies: c.companies, posts: c.posts_30d })}</p>
                  </div>
                </div>
                <div className="mt-auto flex items-center justify-between gap-2">
                  <Link href={href(locale, `/communities/${encodeURIComponent(c.slug)}`)} className="text-sm font-semibold text-primary hover:underline">{t("social.open_community")}</Link>
                  <FollowButton kind="sector" id={c.slug} following={c.joined} signedIn={Boolean(viewer)} loginHref={loginHref} />
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </Container>
  );
}
