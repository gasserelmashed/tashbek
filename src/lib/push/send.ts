import "server-only";
import { connect, constants } from "node:http2";
import { createSign, sign as cryptoSign } from "node:crypto";

// Sends one push to one app install: Android through Firebase Cloud Messaging (HTTP v1), iOS straight
// to Apple (APNs, token auth). Both are optional: without their settings a push is skipped, and the
// in-app notification and email work exactly as before.
//
// Settings (Vercel → Project → Settings → Environment Variables, server only):
//   FCM_SERVICE_ACCOUNT_JSON  the Firebase service account key file (JSON, or the same JSON in base64)
//   APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY (contents of the .p8 file; \n escapes are fine)
//   APNS_BUNDLE_ID (default com.tashbek.app), APNS_ENV (production, the default, or sandbox for Xcode builds)

export type PushMessage = { title: string; body: string; link?: string | null };
export type PushResult = "sent" | "dead_token" | "skipped" | "failed";

const b64url = (input: Buffer | string) => Buffer.from(input).toString("base64url");

export const pushConfigured = { android: () => Boolean(fcmAccount()), ios: () => Boolean(apnsConfig()) };

// ---------------------------------------------------------------------------------- Android (FCM)

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

function fcmAccount(): ServiceAccount | null {
  const raw = process.env.FCM_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const acc = JSON.parse(json) as ServiceAccount;
    return acc.project_id && acc.client_email && acc.private_key ? acc : null;
  } catch {
    return null;
  }
}

let fcmToken: { value: string; expires: number } | null = null;

async function fcmAccessToken(acc: ServiceAccount) {
  if (fcmToken && fcmToken.expires > Date.now() + 60_000) return fcmToken.value;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify({
    iss: acc.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }))}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(acc.private_key.replace(/\\n/g, "\n"));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(signature)}` }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`fcm auth ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  fcmToken = { value: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return fcmToken.value;
}

async function sendAndroid(token: string, msg: PushMessage): Promise<PushResult> {
  const acc = fcmAccount();
  if (!acc) return "skipped";
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${acc.project_id}/messages:send`, {
    method: "POST",
    headers: { authorization: `Bearer ${await fcmAccessToken(acc)}`, "content-type": "application/json" },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: msg.title, body: msg.body },
        data: msg.link ? { link: msg.link } : {},
        android: { priority: "high", notification: { color: "#3D2FC4", default_sound: true } },
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return "sent";
  const text = await res.text();
  // 404 UNREGISTERED: the app was removed or the token rotated. INVALID_ARGUMENT on the token: never valid.
  if (res.status === 404 || /UNREGISTERED|registration token is not a valid/i.test(text)) return "dead_token";
  throw new Error(`fcm ${res.status}: ${text.slice(0, 200)}`);
}

// ------------------------------------------------------------------------------------- iOS (APNs)

function apnsConfig() {
  const keyId = process.env.APNS_KEY_ID?.trim();
  const teamId = process.env.APNS_TEAM_ID?.trim();
  const key = process.env.APNS_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (!keyId || !teamId || !key) return null;
  return {
    keyId, teamId, key,
    topic: process.env.APNS_BUNDLE_ID?.trim() || "com.tashbek.app",
    host: process.env.APNS_ENV === "sandbox" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com",
  };
}

let apnsJwt: { value: string; issued: number } | null = null;

function apnsToken(cfg: NonNullable<ReturnType<typeof apnsConfig>>) {
  // Apple wants the token refreshed at most every 20 minutes and at least every hour.
  if (apnsJwt && Date.now() - apnsJwt.issued < 40 * 60_000) return apnsJwt.value;
  const unsigned = `${b64url(JSON.stringify({ alg: "ES256", kid: cfg.keyId }))}.${b64url(JSON.stringify({ iss: cfg.teamId, iat: Math.floor(Date.now() / 1000) }))}`;
  const signature = cryptoSign("sha256", Buffer.from(unsigned), { key: cfg.key, dsaEncoding: "ieee-p1363" });
  apnsJwt = { value: `${unsigned}.${b64url(signature)}`, issued: Date.now() };
  return apnsJwt.value;
}

function sendIos(token: string, msg: PushMessage): Promise<PushResult> {
  const cfg = apnsConfig();
  if (!cfg) return Promise.resolve("skipped");
  const payload = JSON.stringify({ aps: { alert: { title: msg.title, body: msg.body }, sound: "default" }, ...(msg.link ? { link: msg.link } : {}) });
  return new Promise((resolve, reject) => {
    const client = connect(cfg.host);
    client.on("error", reject);
    const req = client.request({
      [constants.HTTP2_HEADER_METHOD]: "POST",
      [constants.HTTP2_HEADER_PATH]: `/3/device/${token}`,
      authorization: `bearer ${apnsToken(cfg)}`,
      "apns-topic": cfg.topic,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "content-type": "application/json",
    });
    req.setTimeout(10_000, () => { req.close(); client.close(); reject(new Error("apns timeout")); });
    let status = 0;
    let body = "";
    req.on("response", (headers) => { status = Number(headers[constants.HTTP2_HEADER_STATUS]); });
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      client.close();
      if (status === 200) return resolve("sent");
      // 410: the app was removed. BadDeviceToken: not a token for this app and environment.
      if (status === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(body)) return resolve("dead_token");
      reject(new Error(`apns ${status}: ${body.slice(0, 200)}`));
    });
    req.on("error", (e) => { client.close(); reject(e); });
    req.end(payload);
  });
}

export async function sendPush(platform: "ios" | "android", token: string, msg: PushMessage): Promise<PushResult> {
  try {
    return platform === "ios" ? await sendIos(token, msg) : await sendAndroid(token, msg);
  } catch (e) {
    console.error("push failed", platform, e instanceof Error ? e.message : e);
    return "failed";
  }
}
