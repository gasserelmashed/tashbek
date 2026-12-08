"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { logDisclosure, requestIntro } from "@/app/actions";
import type { IntroState } from "@/lib/data";
import type { Opportunity } from "@/lib/types";
import { ResponseRate } from "./ui";

const MONTHLY_CREDITS = 5; // free-tier intro allowance (PRD: intro credits as the metering unit)
const MIN_MESSAGE = 80;

export interface ApplyAccess {
  signedIn: boolean;
  hasProfile: boolean;
  isMember: boolean;
  request: IntroState | null;
  creditsLeft: number;
}

export function ApplyPanel({
  opp,
  orgName,
  responseRate,
  medianHours,
  access,
}: {
  opp: Opportunity;
  orgName: string;
  responseRate: number;
  medianHours: number;
  access: ApplyAccess;
}) {
  const [open, setOpen] = useState(false);
  const status = access.request?.status;
  const canRequest = !status || status === "declined" || status === "expired";

  return (
    <div className="rounded-lg border border-line bg-white p-4">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{opp.applicants} applied</span>
        <span>Closes in {opp.expiresInDays} days</span>
      </div>
      <div className="mt-2">
        <ResponseRate rate={responseRate} medianHours={medianHours} />
      </div>

      {!access.signedIn ? (
        <Link href={`/login?next=/opportunities/${opp.id}`} className="mt-4 block w-full rounded-md bg-accent px-4 py-2 text-center text-sm font-medium text-white hover:bg-accent-strong">
          Sign in to request an intro
        </Link>
      ) : !access.hasProfile ? (
        <Link href="/onboarding" className="mt-4 block w-full rounded-md bg-accent px-4 py-2 text-center text-sm font-medium text-white hover:bg-accent-strong">
          Finish your profile to apply
        </Link>
      ) : access.isMember ? (
        <Link href="/dashboard" className="mt-4 block w-full rounded-md border border-line px-4 py-2 text-center text-sm font-medium hover:bg-surface">
          You posted this — see requests
        </Link>
      ) : (
        <>
          {status === "pending" && (
            <div className="mt-4 rounded-md bg-surface p-3 text-sm">
              <p className="font-medium">Request sent</p>
              <p className="mt-1 text-muted">
                {orgName} has until {new Date(access.request!.expiresAt).toLocaleDateString()} to reply. If they don&apos;t, the request closes and your credit comes back.
              </p>
            </div>
          )}
          {status === "accepted" && (
            <div className="mt-4 rounded-md bg-accent-soft p-3 text-sm text-accent-strong">
              <p className="font-medium">Intro accepted — messaging is open</p>
              <Link href="/messages" className="mt-1 inline-block underline">Go to the conversation</Link>
            </div>
          )}
          {(status === "declined" || status === "expired") && (
            <p className="mt-4 rounded-md bg-surface p-3 text-sm text-muted">
              Your last request {status === "declined" ? "was declined" : "expired without a reply"}. Your credit was returned.
            </p>
          )}
          {canRequest && (
            <button
              onClick={() => setOpen(true)}
              disabled={access.creditsLeft === 0}
              className="mt-4 w-full rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-50"
            >
              Request intro
            </button>
          )}
          <p className="mt-3 text-center text-xs text-muted">
            {access.creditsLeft} of {MONTHLY_CREDITS} intro credits left this month
          </p>
        </>
      )}
      {open && <IntroModal opp={opp} orgName={orgName} remaining={access.creditsLeft} onClose={() => setOpen(false)} />}
    </div>
  );
}

function IntroModal({ opp, orgName, remaining, onClose }: { opp: Opportunity; orgName: string; remaining: number; onClose: () => void }) {
  const [message, setMessage] = useState("");
  const [answers, setAnswers] = useState<string[]>(opp.questions.map(() => ""));
  const [nda, setNda] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const valid = message.trim().length >= MIN_MESSAGE && answers.every((a) => a.trim().length > 0) && nda;

  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(560px,calc(100%-2rem))] rounded-lg border border-line p-0 backdrop:bg-black/30">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          setError(null);
          start(async () => {
            const res = await requestIntro(opp.id, message, answers, nda);
            if (res.error) setError(res.error);
            else ref.current?.close();
          });
        }}
        className="p-5"
      >
        <h2 className="text-lg font-semibold">Request an intro to {orgName}</h2>
        <p className="mt-1 text-sm text-muted">{opp.title}</p>
        <label className="mt-4 block text-sm">
          <span className="font-medium">Why you, and why this role</span>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={5}
            required
            className="mt-1 w-full rounded-md border border-line p-2"
            placeholder="What you'd build in the first month, and what you've shipped that proves it."
          />
          <span className={`text-xs ${message.trim().length >= MIN_MESSAGE ? "text-accent-strong" : "text-muted"}`}>
            {message.trim().length}/{MIN_MESSAGE} characters minimum
          </span>
        </label>
        {opp.questions.map((q, i) => (
          <label key={q} className="mt-3 block text-sm">
            <span className="font-medium">{q}</span>
            <input
              value={answers[i]}
              onChange={(e) => setAnswers(answers.map((a, j) => (j === i ? e.target.value : a)))}
              required
              className="mt-1 w-full rounded-md border border-line p-2"
            />
          </label>
        ))}
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input type="checkbox" checked={nda} onChange={(e) => setNda(e.target.checked)} className="mt-1" />
          <span>I will keep the gated detail confidential. The founder can see when I open it.</span>
        </label>
        {error && <p role="alert" className="mt-3 text-sm text-warn">{error}</p>}
        <div className="mt-5 flex items-center justify-between">
          <span className="text-xs text-muted">Uses 1 of your {remaining} remaining credits</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => ref.current?.close()} className="rounded-md border border-line px-3 py-1.5 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={!valid || pending} className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
              {pending ? "Sending…" : "Send request"}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}

/** Logs that an accepted requester opened the gated detail (shown to the founder). */
export function DisclosureLogger({ oppId }: { oppId: string }) {
  useEffect(() => {
    void logDisclosure(oppId);
  }, [oppId]);
  return null;
}
