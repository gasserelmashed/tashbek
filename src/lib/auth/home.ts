// Where each kind of account belongs. Only a founder without a company is sent to the company form
// (/onboarding); the platform team goes to /admin, accelerator members to /org, investors to
// /investor and talent (people who work for a share) to /talent.
type HomeViewer = {
  role: "founder" | "operator";
  company: unknown;
  organizations: unknown[];
  investor: unknown;
  talent?: unknown;
};

export function homePath(viewer: HomeViewer): string {
  if (viewer.company) return "/dashboard";
  if (viewer.role === "operator") return "/admin";
  if (viewer.organizations.length) return "/org";
  if (viewer.investor) return "/investor";
  if (viewer.talent) return "/talent";
  return "/onboarding";
}

/** True only for a founder account that still has to register its company. */
export const needsCompanyForm = (viewer: HomeViewer) => homePath(viewer) === "/onboarding";

/** Where an account without a company belongs (pages that need a company send it here). */
export const noCompanyHome = (viewer: HomeViewer) => homePath({ ...viewer, company: null });

/** A PostgREST embed is a list, a single object or null; true when it holds at least one row. */
export const hasRows = (embed: unknown) => (Array.isArray(embed) ? embed.length > 0 : Boolean(embed));

/** Build the home-path input from the proxy's single profile lookup. */
export function viewerFromLookup(me: {
  role?: string | null;
  companies?: unknown;
  organization_members?: unknown;
  investor_profiles?: unknown;
  talent_profiles?: unknown;
}): HomeViewer {
  return {
    role: me.role === "operator" ? "operator" : "founder",
    company: hasRows(me.companies) ? true : null,
    organizations: hasRows(me.organization_members) ? [true] : [],
    investor: hasRows(me.investor_profiles) ? true : null,
    talent: hasRows(me.talent_profiles) ? true : null,
  };
}
