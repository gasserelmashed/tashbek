import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MessageComposer } from "@/components/intro-response";
import { Avatar, Container, EmptyState, PageHeader } from "@/components/ui";
import { catalog, getInbox } from "@/lib/data";

export const metadata: Metadata = { title: "Messages", robots: { index: false } };

export default function MessagesPage({ searchParams }: PageProps<"/messages">) {
  return (
    <>
      <PageHeader eyebrow="Messages" title="Conversations" lead="Messaging opens only after an intro request is accepted. That keeps every inbox worth reading." />
      <Container className="py-8">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
          <Inbox searchParams={searchParams} />
        </Suspense>
      </Container>
    </>
  );
}

async function Inbox({ searchParams }: { searchParams: PageProps<"/messages">["searchParams"] }) {
  const [{ c }, inbox] = await Promise.all([searchParams, getInbox()]);
  if (!inbox) {
    return <EmptyState title="Sign in to see your messages" body="Conversations open when a founder accepts your intro request, or you accept theirs." action={{ href: "/login?next=/messages", label: "Sign in" }} />;
  }
  const { conversations, outgoing } = inbox;
  const pending = outgoing.filter((r) => r.status === "pending");
  if (conversations.length === 0) {
    return (
      <EmptyState
        title="No conversations yet"
        body={pending.length ? `You have ${pending.length} request${pending.length === 1 ? "" : "s"} awaiting a reply. Chat opens when one is accepted.` : "Request an intro on an opportunity. Chat opens when the founder accepts."}
        action={{ href: "/opportunities", label: "Browse opportunities" }}
      />
    );
  }
  const { getOpportunity } = await catalog();
  const active = conversations.find((x) => x.id === c) ?? conversations[0];
  const opp = active.opportunityId ? getOpportunity(active.opportunityId) : undefined;

  return (
    <div className="grid gap-0 md:grid-cols-[300px_1fr]">
      <ul className="divide-y divide-line rounded-s-lg border border-line">
        {conversations.map((t) => {
          const last = t.messages.at(-1);
          return (
            <li key={t.id}>
              <Link href={`/messages?c=${t.id}`} className={`flex gap-3 p-3 ${t.id === active.id ? "bg-surface" : "hover:bg-surface/60"}`}>
                <Avatar name={t.other.name} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{t.other.name}</p>
                  <p className="truncate text-xs text-muted">{last ? last.body : "Intro accepted — say hello"}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <section className="flex min-h-80 flex-col rounded-e-lg border border-line md:border-s-0">
        <header className="border-b border-line p-3 text-sm">
          <p className="font-medium">
            {active.other.handle ? <Link href={`/u/${active.other.handle}`} className="hover:underline">{active.other.name}</Link> : active.other.name}
          </p>
          {opp && <Link href={`/opportunities/${opp.id}`} className="text-xs text-muted hover:underline">{opp.title}</Link>}
        </header>
        <div className="flex-1 space-y-3 p-4 text-sm">
          {active.messages.length === 0 && <p className="text-muted">No messages yet.</p>}
          {active.messages.map((m) => (
            <p key={m.id} className={`max-w-md whitespace-pre-line rounded-lg p-3 ${m.mine ? "ms-auto bg-accent-soft" : "bg-surface"}`}>{m.body}</p>
          ))}
        </div>
        <MessageComposer conversationId={active.id} />
      </section>
    </div>
  );
}
