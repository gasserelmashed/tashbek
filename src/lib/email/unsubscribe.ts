import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE_URL } from "../supabase/env";

// One-click unsubscribe: a signed token per user, no login, no confirmation page.

function secret() {
  const s = process.env.UNSUBSCRIBE_TOKEN_SECRET;
  if (!s) throw new Error("UNSUBSCRIBE_TOKEN_SECRET is not set");
  return s;
}

export function unsubscribeToken(userId: string) {
  return createHmac("sha256", secret()).update(`unsubscribe:${userId}`).digest("base64url");
}

export function verifyUnsubscribe(userId: string, token: string) {
  const expected = Buffer.from(unsubscribeToken(userId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function unsubscribeUrl(userId: string) {
  return `${SITE_URL}/api/unsubscribe?u=${userId}&t=${unsubscribeToken(userId)}`;
}

export function openPixelUrl(logId: string) {
  const t = createHmac("sha256", secret()).update(`open:${logId}`).digest("base64url");
  return `${SITE_URL}/api/email/open?l=${logId}&t=${t}`;
}

export function verifyOpen(logId: string, token: string) {
  const expected = Buffer.from(createHmac("sha256", secret()).update(`open:${logId}`).digest("base64url"));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
