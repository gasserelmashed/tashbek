"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useLang } from "@/lib/use-lang";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { matchAction } from "@/lib/actions/founder";
import { track } from "@/lib/analytics";
import { Button } from "../ui/button";

export function MatchActions({ matchId, kind, state, feedback, score }: {
  matchId: string; kind: "opportunity" | "company"; state: string; feedback: string | null; score: number | null;
}) {
  const t = useTranslations("matches");
  const locale = useLang();
  const [current, setCurrent] = useState(state);
  const [fb, setFb] = useState(feedback);
  const [pending, start] = useTransition();

  const act = (action: "save" | "dismiss" | "useful" | "not_useful") =>
    start(async () => {
      const r = await matchAction({ matchId, action, locale });
      if ("error" in r) return;
      if (action === "save") { setCurrent("saved"); track("opportunity_saved", { match_id: matchId, ai_score: score }); }
      if (action === "dismiss") setCurrent("dismissed");
      if (action === "useful" || action === "not_useful") { setFb(action); track("match_feedback", { match_id: matchId, value: action, ai_score: score, kind }); }
    });

  if (current === "dismissed") return <p className="text-sm text-muted" role="status">{t("dismissed")}</p>;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-2">
        {kind === "opportunity" ? (
          <Button size="sm" variant="secondary" disabled={pending || current === "saved"} onClick={() => act("save")}>
            {current === "saved" ? t("saved") : t("save")}
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => act("dismiss")}>{t("dismiss")}</Button>
      </div>
      <div className="flex items-center gap-1 text-sm" role="group" aria-label={t("was_useful")}>
        <span className="text-muted">{t("was_useful")}</span>
        <Button size="sm" variant={fb === "useful" ? "primary" : "ghost"} aria-pressed={fb === "useful"} disabled={pending} onClick={() => act("useful")} aria-label={t("useful")}>
          <ThumbsUp className="size-4" aria-hidden="true" />
        </Button>
        <Button size="sm" variant={fb === "not_useful" ? "primary" : "ghost"} aria-pressed={fb === "not_useful"} disabled={pending} onClick={() => act("not_useful")} aria-label={t("not_useful")}>
          <ThumbsDown className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
