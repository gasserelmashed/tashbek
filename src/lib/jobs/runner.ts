import "server-only";
import { adminClient } from "../supabase/admin";
import { cairoToday } from "../matching/filters";
import { FatalRunError, matchCompany, matchCompanyPairs, matchOpportunity, releaseCompanyMatches } from "./matching";
import { sendDeadlineReminders, sendWeeklyDigest, sendWelcome } from "./emails";

export type JobRow = { id: number; kind: string; payload: Record<string, unknown>; attempts: number };

/** Nightly 03:00 Cairo: close anything past its deadline, then a catch-up run for anything missed. */
async function nightly() {
  const db = adminClient();
  const today = cairoToday();
  const { data: closed } = await db.from("opportunities").update({ status: "closed" }).eq("status", "published").lt("deadline", today).select("id,slug");
  const { data: open } = await db.from("opportunities").select("id").eq("status", "published").gte("deadline", today);
  for (const o of open ?? []) await db.rpc("worker_enqueue", { p_kind: "match_opportunity", p_payload: { opportunity_id: o.id, catch_up: true }, p_delay_seconds: 0 });
  const released = await releaseCompanyMatches();
  return { closed: closed?.length ?? 0, catchUp: open?.length ?? 0, ...released, revalidate: (closed?.length ?? 0) > 0 };
}

async function dispatch(job: JobRow): Promise<Record<string, unknown>> {
  const p = job.payload;
  switch (job.kind) {
    case "match_opportunity":
      return matchOpportunity(String(p.opportunity_id), p.rerun ? "rerun" : p.catch_up ? "nightly_catch_up" : "published");
    case "match_company":
      return matchCompany(String(p.company_id), "company_profile");
    case "match_company_pairs":
      return matchCompanyPairs(String(p.company_id));
    case "welcome_email":
      return sendWelcome(String(p.user_id));
    case "weekly_digest":
      return sendWeeklyDigest();
    case "deadline_reminders":
      return sendDeadlineReminders();
    case "nightly":
      return nightly();
    default:
      throw new Error(`unknown job kind ${job.kind}`);
  }
}

/** Claim and run queued jobs until the time budget runs out. Returns a summary for the response. */
export async function runQueue(budgetMs: number) {
  const db = adminClient();
  const started = Date.now();
  const summary: { id: number; kind: string; ok: boolean; result?: unknown; error?: string }[] = [];
  let revalidate = false;

  while (Date.now() - started < budgetMs) {
    const { data: jobs, error } = await db.rpc("worker_claim_jobs", { p_limit: 3 });
    if (error) throw new Error(`claim: ${error.message}`);
    if (!jobs?.length) break;
    await Promise.all(
      (jobs as JobRow[]).map(async (job) => {
        try {
          const result = await dispatch(job);
          if ((result as { revalidate?: boolean }).revalidate) revalidate = true;
          await db.rpc("worker_finish_job", { p_id: job.id, p_ok: true, p_error: null });
          summary.push({ id: job.id, kind: job.kind, ok: true, result });
        } catch (e) {
          const message = e instanceof FatalRunError ? `AI unavailable: ${e.message}` : e instanceof Error ? e.message : String(e);
          await db.rpc("worker_finish_job", { p_id: job.id, p_ok: false, p_error: message });
          summary.push({ id: job.id, kind: job.kind, ok: false, error: message });
        }
      }),
    );
  }
  return { summary, revalidate };
}
