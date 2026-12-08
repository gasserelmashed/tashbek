"use client";
import { use, useActionState, useState } from "react";
import { signIn, signUp } from "@/app/actions";

export function AuthForm({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = use(searchParams);
  const next = typeof params.next === "string" ? params.next : "/dashboard";
  const [mode, setMode] = useState<"in" | "up">(params.mode === "up" ? "up" : "in");
  const [inState, inAction, inPending] = useActionState(signIn, null);
  const [upState, upAction, upPending] = useActionState(signUp, null);
  const state = mode === "in" ? inState : upState;
  const pending = mode === "in" ? inPending : upPending;

  if (mode === "up" && upState?.ok) {
    return (
      <div className="max-w-md rounded-lg border border-line p-6">
        <p className="font-semibold">Check your email</p>
        <p className="mt-1 text-sm text-muted">We sent a confirmation link. Open it on this device to finish creating your account.</p>
      </div>
    );
  }

  return (
    <form action={mode === "in" ? inAction : upAction} className="max-w-md space-y-4 rounded-lg border border-line p-6">
      <div role="tablist" className="flex gap-1 rounded-md bg-surface p-1 text-sm">
        {(["in", "up"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`flex-1 rounded px-3 py-1.5 ${mode === m ? "bg-white font-medium shadow-sm" : "text-muted"}`}>
            {m === "in" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Email</span>
        <input name="email" type="email" required autoComplete="email" className="input" />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Password</span>
        <input name="password" type="password" required minLength={8} autoComplete={mode === "in" ? "current-password" : "new-password"} className="input" />
      </label>
      {params.error === "link" && !state && <p className="text-sm text-warn">That link has expired. Sign in, or create the account again.</p>}
      {state?.error && <p role="alert" className="text-sm text-warn">{state.error}</p>}
      <button disabled={pending} className="w-full rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-50">
        {pending ? "One moment…" : mode === "in" ? "Sign in" : "Create account"}
      </button>
    </form>
  );
}
