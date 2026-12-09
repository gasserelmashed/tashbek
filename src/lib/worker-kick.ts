import "server-only";
import { SITE_URL } from "./supabase/env";

/** Ask the worker to drain the queue now rather than at the next cron tick. Best effort. */
export async function kickWorker() {
  const secret = process.env.CRON_SECRET;
  if (!secret) return;
  try {
    await fetch(`${SITE_URL}/api/cron/worker`, { method: "POST", headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(2000) });
  } catch {
    // The minute tick picks the job up anyway.
  }
}
