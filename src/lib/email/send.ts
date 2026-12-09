import "server-only";
import { render } from "@react-email/components";
import { Resend } from "resend";
import type { ReactElement } from "react";
import { adminClient } from "../supabase/admin";
import { openPixelUrl, unsubscribeUrl } from "./unsubscribe";
import { trackServer } from "../analytics-server";

// The single send path for every non-auth email. The global cap (3 per founder per 7 days, or
// the founder's lower setting) is enforced here, atomically in the database, not in each job.

export type Template = "welcome" | "weekly_digest" | "urgent" | "company_match" | "deadline_reminder";

export type SendResult = { status: "sent" | "capped" | "skipped" | "failed"; logId?: string; error?: string };

let resend: Resend | null = null;

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(args: {
  userId: string;
  to: string;
  template: Template;
  subject: string;
  build: (links: { unsubscribeUrl: string; pixelUrl?: string }) => ReactElement;
}): Promise<SendResult> {
  const db = adminClient();
  if (/\.invalid$/i.test(args.to)) {
    await db.from("email_log").insert({ user_id: args.userId, to_email: args.to, template: args.template, subject: args.subject, status: "skipped", error: "seed address" });
    return { status: "skipped" };
  }

  const { data: logId, error } = await db.rpc("worker_reserve_email", {
    p_user: args.userId, p_template: args.template, p_subject: args.subject, p_to: args.to,
  });
  if (error) return { status: "failed", error: error.message };
  if (!logId) return { status: "capped" };

  const unsub = unsubscribeUrl(args.userId);
  const html = await render(args.build({ unsubscribeUrl: unsub, pixelUrl: args.template === "weekly_digest" ? openPixelUrl(logId) : undefined }));

  if (!emailConfigured()) {
    await db.from("email_log").update({ status: "skipped", error: "email provider not configured (RESEND_API_KEY, EMAIL_FROM)" }).eq("id", logId);
    return { status: "skipped", logId };
  }

  resend ??= new Resend(process.env.RESEND_API_KEY);
  const { data, error: sendError } = await resend.emails.send({
    from: process.env.EMAIL_FROM!,
    to: args.to,
    subject: args.subject,
    html,
    headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  });
  if (sendError || !data) {
    await db.from("email_log").update({ status: "failed", error: sendError?.message ?? "no response" }).eq("id", logId);
    return { status: "failed", logId, error: sendError?.message };
  }
  await db.from("email_log").update({ status: "sent", provider_id: data.id }).eq("id", logId);
  if (args.template === "weekly_digest") await trackServer(args.userId, "digest_sent");
  return { status: "sent", logId };
}
