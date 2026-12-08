"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Opportunity } from "@/lib/types";
import { ResponseRate } from "./ui";

const MONTHLY_CREDITS = 5; // free-tier intro allowance (PRD: intro credits as the metering unit)
const MIN_MESSAGE = 80;
const KEY = "tashbek:intro-requests";

type Status = "none" | "pending" | "accepted";

// Demo persistence in localStorage; replace with the intro_requests table.
function readRequests(): Record<string, Status> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}
const listeners = new Set<() => void>();
function writeRequests(r: Record<string, Status>) {
  localStorage.setItem(KEY, JSON.stringify(r));
  listeners.forEach((l) => l());
}
function useRequests(): Record<string, Status> {
  const snap = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => localStorage.getItem(KEY) ?? "{}",
    () => "{}",
  );
  try {
    return JSON.parse(snap);
  } catch {
    return {};
  }
}

export function ApplyPanel({
  opp,
  orgName,
  responseRate,
  medianHours,
}: {
  opp: Opportunity;
  orgName: string;
  responseRate: number;
  medianHours: number;
}) {
  const requests = useRequests();
  const status: Status = requests[opp.id] ?? "none";
  const used = Object.values(requests).filter((s) => s !== "none").length;
  const remaining = Math.max(0, MONTHLY_CREDITS - used);
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-lg border border-line bg-white p-4">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{opp.applicants} applied</span>
        <span>Closes in {opp.expiresInDays} days</span>
      </div>
      <div className="mt-2">
        <ResponseRate rate={responseRate} medianHours={medianHours} />
      </div>
      {status === "none" && (
        <button
          onClick={() => setOpen(true)}
          disabled={remaining === 0}
          className="mt-4 w-full rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-50"
        >
          Request intro
        </button>
      )}
      {status === "pending" && (
        <div className="mt-4 rounded-md bg-surface p-3 text-sm">
          <p className="font-medium">Request sent</p>
          <p className="mt-1 text-muted">
            {orgName} has 7 days to reply. If they don&apos;t, the request closes and your credit comes back.
          </p>
          <button onClick={() => writeRequests({ ...readRequests(), [opp.id]: "accepted" })} className="mt-2 text-xs text-accent underline">
            Demo: simulate the founder accepting
          </button>
        </div>
      )}
      {status === "accepted" && (
        <div className="mt-4 rounded-md bg-accent-soft p-3 text-sm text-accent-strong">
          <p className="font-medium">Intro accepted — messaging is open</p>
          <Link href="/messages" className="mt-1 inline-block underline">Go to the conversation</Link>
        </div>
      )}
      <p className="mt-3 text-center text-xs text-muted">
        {remaining} of {MONTHLY_CREDITS} intro credits left this month
      </p>
      {open && <IntroModal opp={opp} orgName={orgName} remaining={remaining} onClose={() => setOpen(false)} />}
    </div>
  );
}

function IntroModal({ opp, orgName, remaining, onClose }: { opp: Opportunity; orgName: string; remaining: number; onClose: () => void }) {
  const [message, setMessage] = useState("");
  const [answers, setAnswers] = useState<string[]>(opp.questions.map(() => ""));
  const [nda, setNda] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const valid = message.trim().length >= MIN_MESSAGE && answers.every((a) => a.trim().length > 0) && nda;

  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(560px,calc(100%-2rem))] rounded-lg border border-line p-0 backdrop:bg-black/30">
      <form
        method="dialog"
        onSubmit={(e) => {
          if (!valid) return e.preventDefault();
          writeRequests({ ...readRequests(), [opp.id]: "pending" });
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
        <div className="mt-5 flex items-center justify-between">
          <span className="text-xs text-muted">Uses 1 of your {remaining} remaining credits</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => ref.current?.close()} className="rounded-md border border-line px-3 py-1.5 text-sm">
              Cancel
            </button>
            <button type="submit" disabled={!valid} className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
              Send request
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}

/** Staged disclosure: detail is released only after an accepted request. */
export function GatedDetail({ oppId, detail }: { oppId: string; detail: string }) {
  const requests = useRequests();
  const unlocked = requests[oppId] === "accepted";
  return (
    <section className="rounded-lg border border-line p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Founder&apos;s private detail</h2>
        <span className="text-xs text-muted">{unlocked ? "Unlocked — access is logged" : "Released on an accepted request"}</span>
      </div>
      {unlocked ? (
        <p className="mt-2 text-sm">{detail}</p>
      ) : (
        <div className="mt-2 select-none text-sm text-muted blur-[3px]" aria-hidden>
          {detail.replace(/[A-Za-z0-9]/g, "x")}
        </div>
      )}
    </section>
  );
}
