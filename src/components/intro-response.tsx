"use client";
import { useState, useTransition } from "react";
import { respondIntro, sendMessage } from "@/app/actions";

export function IntroResponse({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const act = (accept: boolean) =>
    start(async () => {
      const res = await respondIntro(id, accept);
      if (res.error) setError(res.error);
    });
  return (
    <div className="mt-2">
      <div className="flex gap-2">
        <button disabled={pending} onClick={() => act(true)} className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-white disabled:opacity-50">Accept and open chat</button>
        <button disabled={pending} onClick={() => act(false)} className="rounded-md border border-line px-3 py-1 text-xs disabled:opacity-50">Decline</button>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-warn">{error}</p>}
    </div>
  );
}

export function MessageComposer({ conversationId }: { conversationId: string }) {
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!body.trim()) return;
        start(async () => {
          const res = await sendMessage(conversationId, body);
          if (res.error) setError(res.error);
          else setBody("");
        });
      }}
      className="border-t border-line p-3"
    >
      <div className="flex gap-2">
        <input value={body} onChange={(e) => setBody(e.target.value)} className="input" placeholder="Write a message" aria-label="Message" maxLength={5000} />
        <button disabled={pending || !body.trim()} className="rounded-md bg-accent px-4 text-sm font-medium text-white disabled:opacity-50">Send</button>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-warn">{error}</p>}
    </form>
  );
}
