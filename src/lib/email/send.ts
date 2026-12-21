import "server-only";
import { render } from "@react-email/components";
import { Resend } from "resend";
import nodemailer, { type Transporter } from "nodemailer";
import type { ReactElement } from "react";
import { adminClient } from "../supabase/admin";
import { openPixelUrl, unsubscribeUrl } from "./unsubscribe";
import { trackServer } from "../analytics-server";

// The single send path for every non-auth email. The global cap (3 per founder per 7 days, or
// the founder's lower setting) is enforced here, atomically in the database, not in each job.

export type Template = "welcome" | "weekly_digest" | "urgent" | "company_match" | "deadline_reminder" | "weekly_intros";

export type SendResult = { status: "sent" | "capped" | "skipped" | "failed"; logId?: string; error?: string };

let resend: Resend | null = null;
let gmail: Transporter | null = null;

// Two providers. Resend (own domain) wins when configured; Gmail SMTP is the stopgap until the
// domain exists: GMAIL_USER + GMAIL_APP_PASSWORD (a Google app password, never the account password).
// Switching back to Resend is a config change only: set RESEND_API_KEY and EMAIL_FROM.
export type Provider = "resend" | "gmail";

export function emailProvider(): Provider | null {
  if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) return "resend";
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) return "gmail";
  return null;
}

export function emailConfigured() {
  return emailProvider() !== null;
}

// Gmail allows about 500 recipients a day on a personal account; stay under it so the account
// isn't locked. Counted across all sends in the last 24 hours, before a founder's weekly slot is used.
const GMAIL_DAILY_LIMIT = Number(process.env.GMAIL_DAILY_LIMIT) || 400;

async function gmailDayFull(db: ReturnType<typeof adminClient>) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error } = await db.from("email_log").select("id", { count: "exact", head: true })
    .in("status", ["reserved", "sent", "delivered", "opened"]).gte("sent_at", since);
  if (error) return false;
  return (count ?? 0) >= GMAIL_DAILY_LIMIT;
}

async function deliver(provider: Provider, msg: { to: string; subject: string; html: string; headers: Record<string, string> }) {
  if (provider === "resend") {
    resend ??= new Resend(process.env.RESEND_API_KEY);
    const { data, error } = await resend.emails.send({ from: process.env.EMAIL_FROM!, ...msg });
    if (error || !data) return { error: error?.message ?? "no response" };
    return { id: data.id };
  }
  const user = process.env.GMAIL_USER!;
  gmail ??= nodemailer.createTransport({
    host: "smtp.gmail.com", port: 465, secure: true,
    auth: { user, pass: process.env.GMAIL_APP_PASSWORD!.replace(/\s+/g, "") },
  });
  try {
    const info = await gmail.sendMail({ from: { name: process.env.EMAIL_FROM_NAME || "Tashbek", address: user }, ...msg });
    return { id: info.messageId };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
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

  const provider = emailProvider();
  if (provider === "gmail" && (await gmailDayFull(db))) {
    await db.from("email_log").insert({ user_id: args.userId, to_email: args.to, template: args.template, subject: args.subject, status: "skipped", error: `daily Gmail limit (${GMAIL_DAILY_LIMIT}) reached` });
    return { status: "skipped" };
  }

  const { data: logId, error } = await db.rpc("worker_reserve_email", {
    p_user: args.userId, p_template: args.template, p_subject: args.subject, p_to: args.to,
  });
  if (error) return { status: "failed", error: error.message };
  if (!logId) return { status: "capped" };

  const unsub = unsubscribeUrl(args.userId);
  const html = await render(args.build({ unsubscribeUrl: unsub, pixelUrl: args.template === "weekly_digest" ? openPixelUrl(logId) : undefined }));

  if (!provider) {
    await db.from("email_log").update({ status: "skipped", error: "email provider not configured (RESEND_API_KEY + EMAIL_FROM, or GMAIL_USER + GMAIL_APP_PASSWORD)" }).eq("id", logId);
    return { status: "skipped", logId };
  }

  const sent = await deliver(provider, {
    to: args.to,
    subject: args.subject,
    html,
    headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  });
  if (!("id" in sent) || !sent.id) {
    const message = "error" in sent ? sent.error : "no response";
    await db.from("email_log").update({ status: "failed", error: `${provider}: ${message}` }).eq("id", logId);
    return { status: "failed", logId, error: message };
  }
  await db.from("email_log").update({ status: "sent", provider_id: sent.id }).eq("id", logId);
  if (args.template === "weekly_digest") await trackServer(args.userId, "digest_sent");
  return { status: "sent", logId };
}

/**
 * Operator check that the provider works: one short email to the sending address itself, never to
 * anyone else. Queue it with `insert into public.job_queue (kind) values ('test_email');`
 */
export async function sendTestEmail(): Promise<SendResult> {
  const provider = emailProvider();
  if (!provider) return { status: "skipped", error: "no email provider configured" };
  const to = provider === "gmail" ? process.env.GMAIL_USER! : (process.env.EMAIL_FROM!.match(/<([^>]+)>/)?.[1] ?? process.env.EMAIL_FROM!);
  const subject = "Tashbek test email · رسالة تجريبية من تشبيك";
  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;color:#0A0A0A"><p>وصلت. تشبيك يقدر يبعت إيميلات دلوقتي عن طريق ${provider === "gmail" ? "Gmail" : "Resend"}.</p><p dir="ltr" style="text-align:left">It works. Tashbek can now send email through ${provider === "gmail" ? "Gmail" : "Resend"}.</p></div>`;
  const db = adminClient();
  const sent = await deliver(provider, { to, subject, html, headers: {} });
  const ok = "id" in sent && Boolean(sent.id);
  await db.from("email_log").insert({
    to_email: to, template: "test", subject, status: ok ? "sent" : "failed",
    provider_id: ok ? (sent as { id: string }).id : null, error: ok ? null : `${provider}: ${"error" in sent ? sent.error : "no response"}`,
  });
  return ok ? { status: "sent" } : { status: "failed", error: "error" in sent ? sent.error : "no response" };
}

/**
 * Account emails (invitations, application decisions, notices to the platform team). They answer
 * something the person or their team did, so the weekly founder cap does not apply; the Gmail
 * daily limit and the .invalid guard still do. Logged in email_log like every other send.
 */
export async function sendTransactional(args: {
  to: string;
  template: "org_invite" | "org_application_received" | "org_application_rejected" | "org_application_new"
    | "investor_application_new" | "investor_approved" | "investor_rejected" | "investor_access_request" | "investor_access_approved"
    | "talent_application" | "talent_interest" | "talent_accepted";
  subject: string;
  email: ReactElement;
  userId?: string | null;
}): Promise<SendResult> {
  const db = adminClient();
  const base = { user_id: args.userId ?? null, to_email: args.to, template: args.template, subject: args.subject };
  if (/\.invalid$/i.test(args.to)) {
    await db.from("email_log").insert({ ...base, status: "skipped", error: "seed address" });
    return { status: "skipped" };
  }
  const provider = emailProvider();
  if (!provider) {
    await db.from("email_log").insert({ ...base, status: "skipped", error: "email provider not configured" });
    return { status: "skipped", error: "no provider" };
  }
  if (provider === "gmail" && (await gmailDayFull(db))) {
    await db.from("email_log").insert({ ...base, status: "skipped", error: `daily Gmail limit (${GMAIL_DAILY_LIMIT}) reached` });
    return { status: "skipped", error: "daily limit" };
  }
  const html = await render(args.email);
  const sent = await deliver(provider, { to: args.to, subject: args.subject, html, headers: {} });
  const ok = "id" in sent && Boolean(sent.id);
  await db.from("email_log").insert({
    ...base, status: ok ? "sent" : "failed",
    provider_id: ok ? (sent as { id: string }).id : null, error: ok ? null : `${provider}: ${"error" in sent ? sent.error : "no response"}`,
  });
  return ok ? { status: "sent" } : { status: "failed", error: "error" in sent ? sent.error : "no response" };
}
