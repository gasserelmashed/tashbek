"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useLang } from "@/lib/use-lang";
import { Bookmark, BookmarkCheck, CheckCircle2, ExternalLink, Send } from "lucide-react";
import { applyToOpportunity, toggleSave, withdrawApplication } from "@/lib/actions/founder";
import { track } from "@/lib/analytics";
import { buttonVariants, Button } from "../ui/button";
import { Textarea } from "../ui/form";
import { cn } from "@/lib/cn";

/** The apply link goes to the organizer's own form. application_clicked is the key outcome event. */
export function ApplyButton({ url, opportunityId, matchId, score, className, label, variant }: { url: string; opportunityId: string; matchId?: string | null; score?: number | null; className?: string; label?: string; variant?: "primary" | "secondary" }) {
  const t = useTranslations("opportunities");
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(buttonVariants({ size: "lg", variant }), className)}
      onClick={() => track("application_clicked", { opportunity_id: opportunityId, match_id: matchId ?? null, ai_score: score ?? null })}
    >
      {label ?? t("apply")}
      <ExternalLink className="size-4" aria-hidden="true" />
      <span className="sr-only">{t("opens_new_tab")}</span>
    </a>
  );
}

export function SaveButton({ opportunityId, matchId, initiallySaved }: { opportunityId: string; matchId?: string | null; initiallySaved: boolean }) {
  const t = useTranslations("opportunities");
  const locale = useLang();
  const [saved, setSaved] = useState(initiallySaved);
  const [pending, start] = useTransition();
  return (
    <Button
      variant="secondary"
      size="lg"
      aria-pressed={saved}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const next = !saved;
          setSaved(next);
          const r = await toggleSave({ opportunityId, matchId, save: next, locale });
          if ("error" in r) setSaved(!next);
          else if (next) track("opportunity_saved", { opportunity_id: opportunityId, match_id: matchId ?? null });
        })
      }
    >
      {saved ? <BookmarkCheck className="size-4" aria-hidden="true" /> : <Bookmark className="size-4" aria-hidden="true" />}
      {saved ? t("saved") : t("save")}
    </Button>
  );
}

/** Apply on Tashbek with the company profile (programs that accept applications here). */
export function ApplyOnTashbek({ opportunityId, organizer, applied }: {
  opportunityId: string; organizer: string;
  applied: { at: string; withdrawable: boolean } | null;
}) {
  const t = useTranslations("opportunities");
  const tAll = useTranslations();
  const locale = useLang();
  const [state, setState] = useState(applied);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (state) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-success/30 bg-success-soft px-4 py-3" role="status">
        <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
        <span className="font-semibold">{t("applied_on", { date: new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium" }).format(new Date(state.at)) })}</span>
        {state.withdrawable ? (
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => start(async () => {
            const r = await withdrawApplication({ opportunityId, locale });
            if ("error" in r) setError(r.error ?? "errors.generic"); else { setState(null); track("application_withdrawn", { opportunity_id: opportunityId }); }
          })}>{t("withdraw")}</Button>
        ) : null}
        {error ? <p className="w-full text-sm text-danger">{tAll(error as never)}</p> : null}
      </div>
    );
  }

  if (!open) {
    return <Button size="lg" onClick={() => setOpen(true)}><Send className="size-4" aria-hidden="true" />{t("apply_on_tashbek")}</Button>;
  }

  return (
    <form className="w-full space-y-3 rounded-lg border border-line bg-surface p-4" onSubmit={(e) => {
      e.preventDefault();
      setError(null);
      start(async () => {
        const r = await applyToOpportunity({ opportunityId, note, locale });
        if ("error" in r) setError(r.error ?? "errors.generic");
        else { setState({ at: new Date().toISOString(), withdrawable: true }); track("application_submitted", { opportunity_id: opportunityId }); }
      });
    }}>
      <label htmlFor="apply-note" className="block font-semibold">{t("apply_note_label")}</label>
      <Textarea id="apply-note" rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("apply_note_placeholder")} />
      <p className="text-sm text-muted">{t("apply_consent", { organizer })}</p>
      {error ? <p className="text-sm text-danger" role="alert">{tAll(error as never)}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{t("apply_send")}</Button>
        <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>{tAll("common.cancel")}</Button>
      </div>
    </form>
  );
}
