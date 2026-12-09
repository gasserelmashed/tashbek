"use client";
import Link from "next/link";
import { useActionState } from "react";
import { signIn, signUp } from "@/app/actions";
import type { RoleFacet } from "@/lib/types";

export function SignInForm({ next, linkError }: { next: string; linkError: boolean }) {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="space-y-4 rounded-lg border border-line bg-white p-6">
      <input type="hidden" name="next" value={next} />
      <Email />
      <Password autoComplete="current-password" />
      {linkError && !state && <p className="text-sm text-warn">That link has expired. Sign in, or create the account again.</p>}
      {state?.error && <p role="alert" className="text-sm text-warn">{state.error}</p>}
      <Submit pending={pending}>Sign in</Submit>
      <p className="text-center text-sm text-muted">
        New to Tashbek? <Link href="/join" className="font-medium text-accent hover:underline">Create an account</Link>
      </p>
    </form>
  );
}

export function SignUpForm({ segment, cta }: { segment: RoleFacet; cta: string }) {
  const [state, action, pending] = useActionState(signUp, null);
  if (state?.ok) {
    return (
      <div className="rounded-lg border border-line bg-white p-6">
        <p className="font-semibold">Check your email</p>
        <p className="mt-1 text-sm text-muted">We sent a confirmation link. Open it on this device and you&apos;ll continue setting up your profile.</p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4 rounded-lg border border-line bg-white p-6">
      <input type="hidden" name="segment" value={segment} />
      <Email />
      <Password autoComplete="new-password" hint="At least 8 characters" />
      {state?.error && <p role="alert" className="text-sm text-warn">{state.error}</p>}
      <Submit pending={pending}>{cta}</Submit>
      <p className="text-center text-xs text-muted">Your email is never shown on your profile.</p>
      <p className="text-center text-sm text-muted">
        Already have an account? <Link href="/login" className="font-medium text-accent hover:underline">Sign in</Link>
      </p>
    </form>
  );
}

function Email() {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">Email</span>
      <input name="email" type="email" required autoComplete="email" className="input" />
    </label>
  );
}

function Password({ autoComplete, hint }: { autoComplete: string; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">Password</span>
      <input name="password" type="password" required minLength={8} autoComplete={autoComplete} className="input" />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <button disabled={pending} className="w-full rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-50">
      {pending ? "One moment…" : children}
    </button>
  );
}
