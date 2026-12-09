"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useLang } from "@/lib/use-lang";
import { Bookmark, BookmarkCheck, ExternalLink } from "lucide-react";
import { toggleSave } from "@/lib/actions/founder";
import { track } from "@/lib/analytics";
import { buttonVariants, Button } from "../ui/button";
import { cn } from "@/lib/cn";

/** The apply link goes to the organizer's own form. application_clicked is the key outcome event. */
export function ApplyButton({ url, opportunityId, matchId, score, className }: { url: string; opportunityId: string; matchId?: string | null; score?: number | null; className?: string }) {
  const t = useTranslations("opportunities");
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(buttonVariants({ size: "lg" }), className)}
      onClick={() => track("application_clicked", { opportunity_id: opportunityId, match_id: matchId ?? null, ai_score: score ?? null })}
    >
      {t("apply")}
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
