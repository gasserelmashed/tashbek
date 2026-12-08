import type { Metadata } from "next";
import { Avatar, Container, PageHeader, Pill } from "@/components/ui";

export const metadata: Metadata = { title: "Messages", robots: { index: false } };

const THREADS = [
  { org: "Masarat", who: "Laila Samir", last: "Great — can we do a call Thursday? I've shared the route data.", unread: true, context: "Technical co-founder · 25–35%" },
  { org: "Raseed", who: "Nour Hassan", last: "Request pending — Nour usually replies within 9 hours.", unread: false, context: "Technical co-founder · 20–30%", pending: true },
];

export default function MessagesPage() {
  return (
    <>
      <PageHeader eyebrow="Messages" title="Conversations" lead="Messaging opens only after an intro request is accepted. That keeps every inbox worth reading." />
      <Container className="grid gap-0 py-8 md:grid-cols-[300px_1fr]">
        <ul className="divide-y divide-line rounded-s-lg border border-line">
          {THREADS.map((t, i) => (
            <li key={t.org} className={`flex gap-3 p-3 ${i === 0 ? "bg-surface" : ""}`}>
              <Avatar name={t.org} size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-medium">{t.who} <span className="text-muted">· {t.org}</span></p>
                <p className="truncate text-xs text-muted">{t.last}</p>
                {t.pending && <Pill>Awaiting acceptance</Pill>}
              </div>
            </li>
          ))}
        </ul>
        <section className="flex min-h-80 flex-col rounded-e-lg border border-line md:border-s-0">
          <header className="border-b border-line p-3 text-sm">
            <p className="font-medium">Laila Samir · Masarat</p>
            <p className="text-xs text-muted">Technical co-founder · 25–35% · 48-month vesting, 12-month cliff</p>
          </header>
          <div className="flex-1 space-y-3 p-4 text-sm">
            <p className="max-w-md rounded-lg bg-surface p-3">Thanks for the request, Omar. Your ledger case study is exactly the kind of system we need. I&apos;ve unlocked the route data.</p>
            <p className="ms-auto max-w-md rounded-lg bg-accent-soft p-3">Thank you — I looked through it. Our compatibility report flags a gap on runway (10 vs 8 months); worth discussing early.</p>
            <p className="max-w-md rounded-lg bg-surface p-3">Great — can we do a call Thursday? I&apos;ve shared the route data.</p>
          </div>
          <form className="flex gap-2 border-t border-line p-3">
            <input className="input" placeholder="Write a message" aria-label="Message" />
            <button type="button" className="rounded-md bg-accent px-4 text-sm font-medium text-white">Send</button>
          </form>
        </section>
      </Container>
    </>
  );
}
