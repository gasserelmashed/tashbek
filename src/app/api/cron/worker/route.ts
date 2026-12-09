import { revalidateTag } from "next/cache";
import { timingSafeEqual } from "node:crypto";
import { runQueue } from "@/lib/jobs/runner";

// Drains the job queue. Called every minute by pg_cron (via pg_net) while work is waiting, and
// right after an operator publishes. Authenticated with CRON_SECRET as a bearer token.
export const maxDuration = 300;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(request: Request) {
  if (!authorized(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { summary, revalidate } = await runQueue(240_000);
  if (revalidate || summary.some((s) => s.kind === "nightly")) revalidateTag("opportunities", "max");
  return Response.json({ ran: summary.length, summary });
}

export const GET = handle;
export const POST = handle;
