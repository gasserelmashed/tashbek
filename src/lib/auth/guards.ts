import "server-only";
import { redirect } from "next/navigation";
import { href, type Locale } from "../i18n";
import { getViewer, type Viewer } from "./session";

// The proxy already redirects; these guards are the authoritative check inside each page and action.

export async function requireUser(locale: Locale, next?: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`${href(locale, "/login")}${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return viewer;
}

export async function requireCompany(locale: Locale) {
  const viewer = await requireUser(locale);
  if (!viewer.company) redirect(href(locale, "/onboarding"));
  return viewer as Viewer & { company: NonNullable<Viewer["company"]> };
}

export async function requireOperator(locale: Locale) {
  const viewer = await requireUser(locale);
  if (viewer.role !== "operator") redirect(href(locale, "/dashboard"));
  return viewer;
}
