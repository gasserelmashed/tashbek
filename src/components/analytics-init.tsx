"use client";

import { useEffect } from "react";
import { initAnalytics } from "@/lib/analytics";

export function AnalyticsInit({ userId }: { userId?: string | null }) {
  useEffect(() => initAnalytics(userId), [userId]);
  return null;
}
