import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { formatDate, href } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { cn } from "@/lib/cn";
import { actorHref, actorName, isUuid, type Conversation, type Message } from "@/lib/social";
import { declineConversation } from "@/lib/actions/social";
import { Alert, Container } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/social/avatar";
import { LiveRefresh, MessageComposer } from "@/components/social/messages";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("social.messages"), robots: { index: false } };
}

/** One conversation. Opening it marks it read. */
export default async function ConversationPage({ params }: Props) {
  const { locale, t } = await pageI18n();
  const id = (await params).id;
  const viewer = await requireUser(locale, href(locale, `/messages/${id}`));
  if (!isUuid(id)) notFound();
  const supabase = await serverClient();
  const [{ data: convs }, { data: rows }] = await Promise.all([
    supabase.rpc("my_conversations"),
    supabase.from("messages").select("id,sender_id,body,created_at").eq("conversation_id", id).order("created_at", { ascending: true }).limit(500),
  ]);
  const conv = ((convs ?? []) as Conversation[]).find((c) => c.id === id);
  if (!conv) notFound();
  if (conv.unread) await supabase.rpc("mark_conversation_read", { p_conversation: id });
  const messages = (rows ?? []) as Message[];
  const name = actorName(conv.other, t);
  const profile = actorHref(locale, conv.other);
  const mineCount = messages.filter((m) => m.sender_id === viewer.id).length;
  const capped = conv.waiting_reply && mineCount >= 3;
  const days = messages.map((m) => formatDate(locale, m.created_at, { dateStyle: "medium" }));

  return (
    <Container className="flex max-w-2xl flex-col gap-4">
      <LiveRefresh />
      <nav aria-label={t("common.breadcrumb")} className="hidden text-sm">
        <Link href={href(locale, "/messages")} className="text-primary hover:underline">{t("social.messages")}</Link>
      </nav>
      <header className="flex items-center gap-3 border-b border-line pb-3">
        <Avatar actor={conv.other} name={name} size={44} />
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold">{profile ? <Link href={profile} className="hover:underline">{name}</Link> : name}</h1>
          {conv.other.headline ? <p className="truncate text-sm text-muted">{conv.other.headline}</p> : <p className="text-sm text-muted">{t(`social.actor_kind.${conv.other.kind}`)}</p>}
        </div>
      </header>

      {conv.is_request ? (
        <Alert tone="info" title={t("social.request_title", { name })}>
          <p>{t("social.request_body")}</p>
          <form action={declineConversation} className="mt-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="conversation_id" value={id} />
            <Button type="submit" size="sm" variant="secondary">{t("social.request_decline")}</Button>
          </form>
        </Alert>
      ) : null}

      <ol className="space-y-2" aria-label={t("social.conversation_with", { name })}>
        {messages.map((m, i) => {
          const mine = m.sender_id === viewer.id;
          const day = days[i];
          const showDay = i === 0 || day !== days[i - 1];
          return (
            <li key={m.id} className="space-y-2">
              {showDay ? <p className="text-center text-xs text-muted">{day}</p> : null}
              <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[85%] rounded-2xl px-4 py-2", mine ? "rounded-ee-md bg-primary text-white" : "rounded-es-md bg-surface ring-1 ring-line")}>
                  <p className="whitespace-pre-line break-words text-[0.95rem] leading-relaxed">{m.body}</p>
                  <p className={cn("mt-0.5 text-end text-[0.7rem]", mine ? "text-white/70" : "text-muted")}>
                    <span className="sr-only">{mine ? t("social.you") : name}, </span>
                    {formatDate(locale, m.created_at, { hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="sticky bottom-20 bg-bg pt-2 lg:bottom-4">
        {conv.declined ? <Alert tone="warning">{t("social.conversation_declined")}</Alert> : (
          <MessageComposer locale={locale} conversationId={id} disabled={capped}
            hint={capped ? t("social.waiting_reply_cap") : conv.waiting_reply ? t("social.waiting_reply_hint") : undefined} />
        )}
      </div>
    </Container>
  );
}
