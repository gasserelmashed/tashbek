"use client";

import posthog from "posthog-js";

// Funnel events from the acceptance criteria. application_clicked is the most important event in
// the product: the closest observable thing to an outcome.
export type AnalyticsEvent =
  | "signup_started" | "signup_completed" | "onboarding_step_completed" | "onboarding_completed" | "company_updated"
  | "match_viewed" | "match_feedback" | "opportunity_saved" | "application_clicked"
  | "application_submitted" | "application_withdrawn" | "org_application_submitted";

let started = false;

export function initAnalytics(userId?: string | null) {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key || typeof window === "undefined") return;
  if (!started) {
    posthog.init(key, { api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com", capture_pageview: true, persistence: "localStorage+cookie" });
    started = true;
  }
  if (userId) posthog.identify(userId);
}

export function track(event: AnalyticsEvent, properties?: Record<string, unknown>) {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY || typeof window === "undefined") return;
  if (!started) initAnalytics();
  posthog.capture(event, properties);
}
