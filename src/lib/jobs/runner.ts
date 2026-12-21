import "server-only";
import { adminClient } from "../supabase/admin";
import { cairoToday } from "../matching/filters";
import { deferSeconds, setAiDeadline, setAiPacer } from "../matching/ai";
import { FatalRunError, matchCompany, matchCompanyPairs, matchOpportunity, releaseCompanyMatches } from "./matching";
import { sendDeadlineReminders, sendIntroEmails, sendWeeklyDigest, sendWelcome } from "./emails";
import { sendTestEmail } from "../email/send";
import { pushNotification } from "./push";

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
    case "intro_emails":
      return sendIntroEmails(String(p.week));
    case "nightly":
      return nightly();
    case "test_email":
      return sendTestEmail();
    case "push_notification":
      return pushNotification(String(p.notification_id));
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
  // Leave a minute for calls already in flight before the function's 300 s limit.
  setAiDeadline(started + budgetMs - 60_000);
  setAiPacer({
    async slot(intervalMs, maxWaitMs, dailyLimit) {
      const { data, error } = await db.rpc("worker_ai_slot", {
        p_interval_ms: Math.round(intervalMs), p_max_wait_ms: Math.round(maxWaitMs), p_daily_limit: Math.round(dailyLimit),
      });
      if (error) throw new Error(`ai slot: ${error.message}`);
      return Number(data);
    },
    async backoff(seconds) {
      await db.rpc("worker_ai_backoff", { p_seconds: Math.ceil(seconds) });
    },
    async quota(dailyLimit) {
      const { data, error } = await db.rpc("worker_ai_quota", { p_daily_limit: Math.round(dailyLimit) });
      if (error) throw new Error(`ai quota: ${error.message}`);
      return Number(data);
    },
    async exhaustDay() {
      await db.rpc("worker_ai_exhaust_day");
    },
  });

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
          const wait = e instanceof FatalRunError ? deferSeconds(e.message) : null;
          if (e instanceof FatalRunError && wait !== null) {
            // Matches already written are kept; the job resumes later without losing an attempt.
            await db.rpc("worker_defer_job", { p_id: job.id, p_seconds: wait, p_note: e.message });
            summary.push({ id: job.id, kind: job.kind, ok: false, error: e.message });
            return;
          }
          const message = e instanceof FatalRunError ? `AI unavailable: ${e.message}` : e instanceof Error ? e.message : String(e);
          await db.rpc("worker_finish_job", { p_id: job.id, p_ok: false, p_error: message });
          summary.push({ id: job.id, kind: job.kind, ok: false, error: message });
        }
      }),
    );
  }
  return { summary, revalidate };
}
