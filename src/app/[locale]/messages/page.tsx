import Link from "next/link";
import { Inbox } from "lucide-react";
import { requireUser } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { href } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { cn } from "@/lib/cn";
import { actorName, timeAgo, type Conversation } from "@/lib/social";
import { Alert, Card, Container, PageHeader } from "@/components/ui/card";
import { Avatar } from "@/components/social/avatar";
import { LiveRefresh } from "@/components/social/messages";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("social.messages"), robots: { index: false } };
}

function Row({ c, locale, t }: { c: Conversation; locale: "ar" | "en"; t: Awaited<ReturnType<typeof pageI18n>>["t"] }) {
  const name = actorName(c.other, t);
  return (
    <li>
      <Link href={href(locale, `/messages/${c.id}`)} className={cn("flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-bg", c.unread && "bg-primary-soft/60")}>
        <Avatar actor={c.other} name={name} size={44} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={cn("truncate", c.unread ? "font-bold" : "font-semibold")}>{name}</span>
            <time className="shrink-0 text-xs text-muted" dateTime={c.last_message_at}>{timeAgo(locale, c.last_message_at)}</time>
          </span>
          <span className="flex items-center justify-between gap-2">
            <span className={cn("truncate text-sm", c.unread ? "text-ink" : "text-muted")}>
              {c.last_from_me ? `${t("social.you")}: ` : ""}{c.last_body}
            </span>
            {c.unread ? <span className="grid min-w-5 place-items-center rounded-full bg-accent px-1.5 text-xs font-bold text-white">{c.unread}</span> : null}
            {c.waiting_reply && !c.unread ? <span className="shrink-0 text-xs text-muted">{t("social.waiting_reply")}</span> : null}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Direct messages: conversations, with requests from people you haven't answered yet on top. */
export default async function MessagesPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  await requireUser(locale, href(locale, "/messages"));
  const supabase = await serverClient();
  const [{ data }, sp] = await Promise.all([supabase.rpc("my_conversations"), searchParams]);
  const all = (data ?? []) as Conversation[];
  const requests = all.filter((c) => c.is_request);
  const chats = all.filter((c) => !c.is_request);
  return (
    <Container className="max-w-2xl">
      <LiveRefresh seconds={20} />
      <PageHeader title={t("social.messages")} description={t("social.messages_description")} />
      {one(sp.declined) ? <Alert tone="info" className="mb-4">{t("social.declined_notice")}</Alert> : null}
      {requests.length ? (
        <section aria-labelledby="requests" className="mb-6 space-y-2">
          <h2 id="requests" className="font-bold">{t("social.requests", { count: requests.length })}</h2>
          <Card className="p-1"><ul>{requests.map((c) => <Row key={c.id} c={c} locale={locale} t={t} />)}</ul></Card>
        </section>
      ) : null}
      {chats.length ? (
        <Card className="p-1"><ul>{chats.map((c) => <Row key={c.id} c={c} locale={locale} t={t} />)}</ul></Card>
      ) : !requests.length ? (
        <Card className="space-y-2 p-8 text-center">
          <Inbox className="mx-auto size-8 text-muted" aria-hidden="true" />
          <p className="font-bold">{t("social.no_messages_title")}</p>
          <p className="text-sm text-muted">{t("social.no_messages_body")}</p>
        </Card>
      ) : null}
    </Container>
  );
}
