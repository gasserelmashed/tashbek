"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";
import { cn } from "@/lib/cn";
import { answerIntro, introFeedback, messageIntro, type IntroMessageState } from "@/lib/actions/intros";
import { FEEDBACK, type Feedback, type IntroState } from "@/lib/intros";
import { Button } from "../ui/button";

/** Yes or not now. Both stay private until both sides say yes. */
export function IntroAnswer({ id, state, open }: { id: string; state: IntroState; open: boolean }) {
  const t = useTranslations("intros");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function answer(yes: boolean) {
    setError(null);
    start(async () => {
      const res = await answerIntro(id, yes);
      if (res.error) { setError(res.error); return; }
      router.refresh();
    });
  }

  if (state === "new") {
    return (
      <div className="space-y-2">
        <div className="flex gap-2">
          <Button size="sm" className="flex-1" disabled={pending} onClick={() => answer(true)}>{t("yes")}</Button>
          <Button size="sm" variant="secondary" className="flex-1" disabled={pending} onClick={() => answer(false)}>{t("not_now")}</Button>
        </div>
        <p className="text-xs text-muted">{t("private_answer")}</p>
        {error ? <p role="alert" className="text-sm text-danger">{t(error.replace(/^intros\./, "") as never)}</p> : null}
      </div>
    );
  }
  if ((state === "waiting" || state === "passed") && open) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted">{state === "waiting" ? t("waiting_body") : t("passed_body")}</p>
        <button type="button" disabled={pending} onClick={() => answer(state === "passed")}
          className="min-h-9 rounded-lg px-2 text-xs font-semibold text-ink underline-offset-4 hover:underline disabled:opacity-50">
          {state === "waiting" ? t("change_to_no") : t("change_to_yes")}
        </button>
        {error ? <p role="alert" className="w-full text-sm text-danger">{t(error.replace(/^intros\./, "") as never)}</p> : null}
      </div>
    );
  }
  return null;
}

/** The first message after a match. Sending opens the conversation. */
export function IntroMessage({ id, locale, suggestion }: { id: string; locale: string; suggestion: string }) {
  const t = useTranslations("intros");
  const [state, action, pending] = useActionState<IntroMessageState, FormData>(messageIntro, null);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="intro_id" value={id} />
      <label className="block">
        <span className="text-sm font-semibold">{t("first_message")}</span>
        <textarea name="body" required maxLength={4000} rows={3} defaultValue={suggestion}
          className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-base focus:border-ink" />
      </label>
      {state?.error ? <p role="alert" className="text-sm text-danger">{t(state.error.replace(/^intros\./, "") as never)}</p> : null}
      <Button type="submit" size="sm" disabled={pending} className="w-full">
        <Send className="size-4" aria-hidden="true" />{pending ? t("sending") : t("send_first_message")}
      </Button>
    </form>
  );
}

/** After a match: did the intro help? One tap. */
export function IntroFeedback({ id, initial }: { id: string; initial: Feedback | null }) {
  const t = useTranslations("intros");
  const [value, setValue] = useState<Feedback | null>(initial);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-muted">{t("feedback_q")}</span>
      {FEEDBACK.map((f) => (
        <button key={f} type="button" disabled={pending} aria-pressed={value === f}
          onClick={() => start(async () => { const r = await introFeedback(id, f); if (r.ok) setValue(f); })}
          className={cn("inline-flex min-h-8 items-center rounded-full border px-3 font-medium transition-opacity active:opacity-70",
            value === f ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink")}>
          {t(`feedback.${f}`)}
        </button>
      ))}
    </div>
  );
}
