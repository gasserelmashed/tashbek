// Where each kind of account belongs. Only a founder without a company is sent to the company form
// (/onboarding); the platform team goes to /admin, accelerator members to /org, investors to /investor.

type HomeViewer = {
  role: "founder" | "operator";
  company: unknown;
  organizations: unknown[];
  investor: unknown;
};

export function homePath(viewer: HomeViewer): string {
  if (viewer.company) return "/dashboard";
  if (viewer.role === "operator") return "/admin";
  if (viewer.organizations.length) return "/org";
  if (viewer.investor) return "/investor";
  return "/onboarding";
}

/** True only for a founder account that still has to register its company. */
export const needsCompanyForm = (viewer: HomeViewer) => homePath(viewer) === "/onboarding";
