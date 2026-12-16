"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MessageSquare, Send } from "lucide-react";
import { sendMessage, startConversation, type MessageState } from "@/lib/actions/social";
import { Button } from "../ui/button";

/** Reply box at the bottom of a conversation. Enter sends on desktop; Shift+Enter makes a new line. */
export function MessageComposer({ locale, conversationId, disabled, hint }: { locale: string; conversationId: string; disabled?: boolean; hint?: string }) {
  const t = useTranslations("social");
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<MessageState, FormData>(sendMessage, null);
  useEffect(() => {
    if (state?.ok) { ref.current?.reset(); router.refresh(); }
  }, [state, router]);
  return (
    <form ref={ref} action={action} className="space-y-1">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="conversation_id" value={conversationId} />
      <div className="flex items-end gap-2">
        <label className="flex-1">
          <span className="sr-only">{t("message_label")}</span>
          <textarea name="body" required maxLength={4000} rows={2} disabled={disabled} placeholder={t("message_placeholder")}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                ref.current?.requestSubmit();
              }
            }}
            className="w-full resize-none rounded-2xl border border-line bg-surface px-4 py-2.5 text-base" />
        </label>
        <Button type="submit" disabled={pending || disabled} aria-label={t("message_send")} className="size-11 rounded-full p-0"><Send className="size-5 rtl:-scale-x-100" aria-hidden="true" /></Button>
      </div>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      {state?.message ? <p role="alert" className="text-xs text-danger">{t(state.message.replace(/^social\./, "") as "errors.generic")}</p> : null}
    </form>
  );
}

/** "Message" button on a startup's, accelerator's or person's page; opens a first-message box. */
export function StartConversation({ locale, kind, id, name, signedIn, loginHref }: {
  locale: string; kind: "company" | "organization" | "person"; id: string; name: string; signedIn: boolean; loginHref: string;
}) {
  const t = useTranslations("social");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<MessageState, FormData>(startConversation, null);
  if (!open) {
    return (
      <Button variant="secondary" size="sm" onClick={() => (signedIn ? setOpen(true) : router.push(loginHref))}>
        <MessageSquare className="size-4" aria-hidden="true" />{t("message")}
      </Button>
    );
  }
  return (
    <form action={action} className="w-full space-y-2 rounded-xl border border-line bg-surface p-3 text-ink">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="target_kind" value={kind} />
      <input type="hidden" name="target_id" value={id} />
      <label className="block text-sm font-semibold">{t("message_to", { name })}
        <textarea name="body" required maxLength={4000} rows={3} autoFocus placeholder={t("message_first_placeholder")}
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm font-normal" />
      </label>
      <p className="text-xs text-muted">{t("message_request_hint")}</p>
      {state?.message ? <p role="alert" className="text-xs text-danger">{t(state.message.replace(/^social\./, "") as "errors.generic")}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}><Send className="size-4 rtl:-scale-x-100" aria-hidden="true" />{t("message_send")}</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{t("cancel")}</Button>
      </div>
    </form>
  );
}

/** Re-reads the page every few seconds while it is visible, so new messages show up. */
export function LiveRefresh({ seconds = 12 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
