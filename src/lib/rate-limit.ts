import "server-only";
import { headers } from "next/headers";
import { adminClient } from "./supabase/admin";

// Hourly limits from the spec: signup 5, login 10, other form submissions 30 per IP.
export const LIMITS = { signup: 5, login: 10, form: 30 } as const;

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

/** True when the request may proceed. Fails open if the limiter itself is unavailable. */
export async function allow(bucket: keyof typeof LIMITS, key?: string) {
  try {
    const { data, error } = await adminClient().rpc("worker_rate_limit", { p_bucket: bucket, p_key: key ?? (await clientIp()), p_max: LIMITS[bucket] });
    if (error) return true;
    return data !== false;
  } catch {
    return true;
  }
}
