import "server-only";
import { redirect } from "next/navigation";
import { href, type Locale } from "../i18n";
import { getViewer, type Viewer } from "./session";
import { homePath } from "./home";

// The proxy already redirects; these guards are the authoritative check inside each page and action.

export async function requireUser(locale: Locale, next?: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`${href(locale, "/login")}${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return viewer;
}

export async function requireCompany(locale: Locale) {
  const viewer = await requireUser(locale);
  if (!viewer.company) redirect(href(locale, homePath(viewer)));
  return viewer as Viewer & { company: NonNullable<Viewer["company"]> };
}

export async function requireOperator(locale: Locale) {
  const viewer = await requireUser(locale);
  if (viewer.role !== "operator") redirect(href(locale, "/dashboard"));
  return viewer;
}

/** An accelerator member. `orgId` picks one when the account belongs to several (defaults to the first). */
export async function requireOrgMember(locale: Locale, orgId?: string | null) {
  const viewer = await requireUser(locale, "/org");
  if (!viewer.organizations.length) redirect(href(locale, homePath(viewer)));
  const org = viewer.organizations.find((o) => o.id === orgId) ?? viewer.organizations[0];
  return { viewer, org };
}

/** A signed-in account with an investor profile (any review status). Without one: the investor sign-up form. */
export async function requireInvestor(locale: Locale) {
  const viewer = await requireUser(locale, `/${locale}/investor`);
  if (!viewer.investor) redirect(href(locale, "/investor/profile"));
  return viewer as Viewer & { investor: NonNullable<Viewer["investor"]> };
}

/** A signed-in account with a talent profile. Without one: the talent sign-up form. */
export async function requireTalent(locale: Locale) {
  const viewer = await requireUser(locale, `/${locale}/talent`);
  if (!viewer.talent) redirect(href(locale, "/talent/profile"));
  return viewer as Viewer & { talent: NonNullable<Viewer["talent"]> };
}
