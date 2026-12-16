"use client";

import { useActionState, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Ellipsis, Flag, Link2, MessageCircle, Pencil, Share2, Trash2, UserPlus, UserCheck } from "lucide-react";
import { cn } from "@/lib/cn";
import { REACTIONS, REACTION_EMOJI, REPORT_REASONS, type FollowKind, type Reaction } from "@/lib/social";
import { deleteComment, deletePost, reactToPost, reportContent, toggleFollow, voteInPoll, type ReportState } from "@/lib/actions/social";
import { Button } from "../ui/button";

// Small interactive pieces of a post: reactions, the poll, follow, share, and the post's menu.
// Each one works for signed-in people and sends visitors to sign in.

type ReactState = { mine: Reaction | null; counts: Partial<Record<Reaction, number>> };

export function ReactionBar({ postId, mine, counts, comments, commentsHref, loginHref, signedIn, shareUrl, shareTitle }: {
  postId: string; mine: Reaction | null; counts: Partial<Record<Reaction, number>>; comments: number; commentsHref: string;
  loginHref: string; signedIn: boolean; shareUrl: string; shareTitle: string;
}) {
  const t = useTranslations("social");
  const router = useRouter();
  const [state, setState] = useState<ReactState>({ mine, counts });
  const [optimistic, apply] = useOptimistic(state, (s: ReactState, next: Reaction) => {
    const c = { ...s.counts };
    if (s.mine) c[s.mine] = Math.max(0, (c[s.mine] ?? 1) - 1);
    const turnOff = s.mine === next;
    if (!turnOff) c[next] = (c[next] ?? 0) + 1;
    return { mine: turnOff ? null : next, counts: c };
  });
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function react(kind: Reaction) {
    if (!signedIn) { router.push(loginHref); return; }
    setError(null);
    start(async () => {
      apply(kind);
      const res = await reactToPost(postId, kind);
      if (res.error) { setError(res.error); return; }
      setState((s) => {
        const c = { ...s.counts };
        if (s.mine) c[s.mine] = Math.max(0, (c[s.mine] ?? 1) - 1);
        if (res.reaction) c[res.reaction] = (c[res.reaction] ?? 0) + 1;
        return { mine: res.reaction ?? null, counts: c };
      });
    });
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <div role="group" aria-label={t("react_label")} className="flex flex-wrap gap-1">
          {REACTIONS.map((r) => {
            const n = optimistic.counts[r] ?? 0;
            const on = optimistic.mine === r;
            return (
              <button key={r} type="button" onClick={() => react(r)} aria-pressed={on}
                aria-label={`${t(`reaction.${r}`)}${n ? ` (${n})` : ""}`} title={t(`reaction_hint.${r}`)}
                className={cn("inline-flex min-h-9 items-center gap-1 rounded-full border px-2.5 text-sm transition-colors",
                  on ? "border-primary bg-primary-soft font-semibold text-primary-strong" : "border-line bg-surface text-ink hover:bg-bg")}>
                <span aria-hidden="true">{REACTION_EMOJI[r]}</span>
                <span className="hidden sm:inline">{t(`reaction.${r}`)}</span>
                {n ? <span className="tabular-nums" aria-hidden="true">{n}</span> : null}
              </button>
            );
          })}
        </div>
        <a href={commentsHref} className="ms-auto inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-sm text-muted hover:bg-bg hover:text-ink">
          <MessageCircle className="size-4" aria-hidden="true" />
          <span>{comments ? t("comments_count", { count: comments }) : t("comment")}</span>
        </a>
        <ShareButton url={shareUrl} title={shareTitle} />
      </div>
      {error ? <p role="alert" className="text-xs text-danger">{t(error.replace(/^social\./, "") as "errors.generic")}</p> : null}
    </div>
  );
}

export function ShareButton({ url, title, label }: { url: string; title: string; label?: string }) {
  const t = useTranslations("social");
  const [copied, setCopied] = useState(false);
  async function share() {
    try {
      if (typeof navigator !== "undefined" && "share" in navigator && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
        await navigator.share({ url, title });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* cancelled */ }
  }
  return (
    <button type="button" onClick={share} className="inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-sm text-muted hover:bg-bg hover:text-ink">
      {copied ? <Check className="size-4 text-success" aria-hidden="true" /> : <Share2 className="size-4" aria-hidden="true" />}
      <span role={copied ? "status" : undefined}>{copied ? t("link_copied") : label ?? t("share")}</span>
    </button>
  );
}

export function PollBox({ postId, options, counts, myVote, signedIn, loginHref }: {
  postId: string; options: string[]; counts: number[]; myVote: number | null; signedIn: boolean; loginHref: string;
}) {
  const t = useTranslations("social");
  const router = useRouter();
  const [state, setState] = useState({ counts, mine: myVote });
  const [pending, start] = useTransition();
  const total = state.counts.reduce((a, b) => a + b, 0);
  const showResults = state.mine !== null;
  function vote(i: number) {
    if (!signedIn) { router.push(loginHref); return; }
    start(async () => {
      const prev = state;
      const c = [...state.counts];
      if (state.mine !== null) c[state.mine] = Math.max(0, c[state.mine] - 1);
      c[i] += 1;
      setState({ counts: c, mine: i });
      const res = await voteInPoll(postId, i);
      if (res.error) setState(prev);
    });
  }
  return (
    <fieldset className="space-y-2" aria-busy={pending}>
      <legend className="sr-only">{t("poll")}</legend>
      {options.map((o, i) => {
        const pct = total ? Math.round((state.counts[i] / total) * 100) : 0;
        const mine = state.mine === i;
        return (
          <button key={i} type="button" onClick={() => vote(i)} aria-pressed={mine}
            className={cn("relative flex min-h-11 w-full items-center justify-between gap-3 overflow-hidden rounded-xl border px-3 text-start text-sm",
              mine ? "border-primary" : "border-line hover:border-primary/50")}>
            {showResults ? <span aria-hidden="true" className="absolute inset-y-0 start-0 bg-primary-soft" style={{ width: `${pct}%` }} /> : null}
            <span className="relative flex items-center gap-2 font-medium">{mine ? <Check className="size-4 text-primary" aria-hidden="true" /> : null}{o}</span>
            {showResults ? <span className="relative tabular-nums text-muted">{pct}%</span> : null}
          </button>
        );
      })}
      <p className="text-xs text-muted">{t("poll_votes", { count: total })}{showResults ? "" : ` · ${t("poll_vote_to_see")}`}</p>
    </fieldset>
  );
}

export function FollowButton({ kind, id, following, signedIn, loginHref, size = "sm", labels }: {
  kind: FollowKind; id: string; following: boolean; signedIn: boolean; loginHref: string; size?: "sm" | "md";
  labels?: { follow: string; following: string };
}) {
  const t = useTranslations("social");
  const router = useRouter();
  const [on, setOn] = useState(following);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const follow = labels?.follow ?? t(kind === "sector" ? "join" : "follow");
  const followingLabel = labels?.following ?? t(kind === "sector" ? "joined" : "following");
  function click() {
    if (!signedIn) { router.push(loginHref); return; }
    setError(null);
    start(async () => {
      setOn(!on);
      const res = await toggleFollow(kind, id);
      if (res.error) { setOn(on); setError(res.error); return; }
      setOn(Boolean(res.following));
      router.refresh();
    });
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button size={size} variant={on ? "secondary" : "primary"} onClick={click} disabled={pending} aria-pressed={on}>
        {on ? <UserCheck className="size-4" aria-hidden="true" /> : <UserPlus className="size-4" aria-hidden="true" />}
        {on ? followingLabel : follow}
      </Button>
      {error ? <span role="alert" className="text-xs text-danger">{t(error.replace(/^social\./, "") as "errors.generic")}</span> : null}
    </span>
  );
}

/** The "…" menu on a post: copy link, edit and delete for the author, report for everyone else. */
export function PostMenu({ postId, isMine, signedIn, editHref, postUrl, locale, loginHref, afterDelete }: {
  postId: string; isMine: boolean; signedIn: boolean; editHref: string; postUrl: string; locale: string; loginHref: string; afterDelete?: string;
}) {
  const t = useTranslations("social");
  const router = useRouter();
  const ref = useRef<HTMLDetailsElement>(null);
  const [mode, setMode] = useState<"menu" | "report" | "confirm">("menu");
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const item = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-start text-sm hover:bg-bg";
  return (
    <details ref={ref} className="relative" onToggle={(e) => { if (!(e.currentTarget as HTMLDetailsElement).open) setMode("menu"); }}>
      <summary className="grid size-9 cursor-pointer list-none place-items-center rounded-full text-muted hover:bg-bg hover:text-ink" aria-label={t("post_menu")}>
        <Ellipsis className="size-5" aria-hidden="true" />
      </summary>
      <div className="absolute end-0 z-30 mt-1 w-64 rounded-xl border border-line bg-surface p-1 shadow-lg">
        {mode === "menu" ? (
          <>
            <button type="button" className={item} onClick={async () => { await navigator.clipboard.writeText(postUrl).catch(() => {}); setCopied(true); }}>
              {copied ? <Check className="size-4 text-success" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}{copied ? t("link_copied") : t("copy_link")}
            </button>
            {isMine ? (
              <>
                <a className={item} href={editHref}><Pencil className="size-4" aria-hidden="true" />{t("edit")}</a>
                <button type="button" className={cn(item, "text-danger")} onClick={() => setMode("confirm")}><Trash2 className="size-4" aria-hidden="true" />{t("delete")}</button>
              </>
            ) : (
              <button type="button" className={item} onClick={() => (signedIn ? setMode("report") : router.push(loginHref))}><Flag className="size-4" aria-hidden="true" />{t("report")}</button>
            )}
          </>
        ) : mode === "confirm" ? (
          <div className="space-y-2 p-2">
            <p className="text-sm">{t("delete_confirm")}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="danger" disabled={pending} onClick={() => start(async () => {
                const res = await deletePost(postId, locale);
                if (res.ok) { if (ref.current) ref.current.open = false; if (afterDelete) router.push(afterDelete); else router.refresh(); }
              })}>{t("delete")}</Button>
              <Button size="sm" variant="secondary" onClick={() => setMode("menu")}>{t("cancel")}</Button>
            </div>
          </div>
        ) : (
          <ReportForm postId={postId} onDone={() => { if (ref.current) ref.current.open = false; }} />
        )}
      </div>
    </details>
  );
}

export function ReportForm({ postId, commentId, onDone }: { postId?: string; commentId?: string; onDone?: () => void }) {
  const t = useTranslations("social");
  const [state, action, pending] = useActionState<ReportState, FormData>(reportContent, null);
  if (state?.ok) {
    return (
      <div className="space-y-2 p-2 text-sm" role="status">
        <p>{t("report_thanks")}</p>
        {onDone ? <Button size="sm" variant="secondary" onClick={onDone}>{t("close")}</Button> : null}
      </div>
    );
  }
  return (
    <form action={action} className="space-y-2 p-2">
      <input type="hidden" name="post_id" value={postId ?? ""} />
      <input type="hidden" name="comment_id" value={commentId ?? ""} />
      <fieldset className="space-y-1">
        <legend className="text-sm font-semibold">{t("report_why")}</legend>
        {REPORT_REASONS.map((r, i) => (
          <label key={r} className="flex min-h-9 items-center gap-2 text-sm">
            <input type="radio" name="reason" value={r} defaultChecked={i === 0} />{t(`report_reason.${r}`)}
          </label>
        ))}
      </fieldset>
      <label className="block text-sm">
        <span className="sr-only">{t("report_note")}</span>
        <textarea name="note" maxLength={500} rows={2} placeholder={t("report_note")} className="w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-sm" />
      </label>
      {state?.message ? <p role="alert" className="text-xs text-danger">{t(state.message.replace(/^social\./, "") as "errors.generic")}</p> : null}
      <Button size="sm" type="submit" disabled={pending}><Flag className="size-4" aria-hidden="true" />{t("report_send")}</Button>
    </form>
  );
}

export function CommentDelete({ id, postId, locale }: { id: string; postId: string; locale: string }) {
  const t = useTranslations("social");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => { await deleteComment(id, postId, locale); router.refresh(); })}
      className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs text-muted hover:bg-bg hover:text-danger">
      <Trash2 className="size-3.5" aria-hidden="true" />{t("delete")}
    </button>
  );
}
