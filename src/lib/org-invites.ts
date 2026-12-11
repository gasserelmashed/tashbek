import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createElement } from "react";
import { SITE_URL } from "./supabase/env";
import { getT, type Locale } from "./i18n";
import { sendTransactional, type SendResult } from "./email/send";
import { OrgInviteEmail } from "./email/org-emails";

// Invitation links carry a random 256-bit token. Only its SHA-256 is stored in the database
// (public.organization_invites.token_hash), so a database read never reveals a usable link.

export function newInviteToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashInviteToken(token) };
}

export function hashInviteToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export const inviteUrl = (locale: Locale, token: string) => `${SITE_URL}/${locale}/invite/${token}`;

/** Tokens are base64url and 43 characters; anything else is not worth a database round trip. */
export const looksLikeToken = (value: string) => /^[A-Za-z0-9_-]{32,64}$/.test(value);

export async function sendInviteEmail(args: {
  locale: Locale; to: string; token: string; orgName: string; inviter: string | null; role: "admin" | "member"; approved?: boolean;
}): Promise<SendResult> {
  const t = getT(args.locale);
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const subject = args.approved ? t("email.org_invite.approved_subject", { org: args.orgName }) : t("email.org_invite.subject", { org: args.orgName });
  return sendTransactional({
    to: args.to,
    template: "org_invite",
    subject,
    email: createElement(OrgInviteEmail, {
      locale: args.locale, orgName: args.orgName, inviter: args.inviter, role: args.role,
      url: inviteUrl(args.locale, args.token), expiresAt, approved: args.approved,
    }),
  });
}
