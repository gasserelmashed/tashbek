import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "./env";

/**
 * Privileged client for background jobs and server-only bookkeeping. Never import from client code
 * ("server-only" makes that a build error).
 *
 * With SUPABASE_SERVICE_ROLE_KEY set it uses the service role. Otherwise it sends CRON_SECRET in
 * the x-worker-secret header; row-level security grants the worker role to requests whose header
 * hashes to the value stored in private.app_settings.
 */
export function adminClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const workerSecret = process.env.CRON_SECRET;
  if (!serviceKey && !workerSecret) throw new Error("Set CRON_SECRET (or SUPABASE_SERVICE_ROLE_KEY) for background jobs.");
  return createClient(SUPABASE_URL, serviceKey ?? SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: serviceKey ? undefined : { headers: { "x-worker-secret": workerSecret! } },
  });
}
