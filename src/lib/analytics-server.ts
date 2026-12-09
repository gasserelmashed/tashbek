import "server-only";

// Server-side PostHog capture for events that happen outside the browser (digest_sent, unsubscribed).
// A no-op until NEXT_PUBLIC_POSTHOG_KEY is set.
export async function trackServer(distinctId: string, event: string, properties: Record<string, unknown> = {}) {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com";
  try {
    await fetch(`${host}/capture/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: key, event, distinct_id: distinctId, properties }),
    });
  } catch {
    // analytics must never break a job
  }
}
