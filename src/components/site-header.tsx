import Link from "next/link";
import { Container } from "./ui";
import { NavLinks } from "./nav-links";

// Primary navigation is fixed and short, and does not change by role (PRD: Navigation model).
export const PRIMARY_NAV = [
  { href: "/startups", label: "Discover" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/matches", label: "Matches" },
  { href: "/messages", label: "Messages" },
  { href: "/dashboard", label: "Dashboard" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
      <Container className="flex h-14 items-center gap-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span aria-hidden className="inline-flex size-6 items-center justify-center rounded bg-accent text-xs font-bold text-white">
            T
          </span>
          Tashbek
        </Link>
        <NavLinks items={PRIMARY_NAV} />
        <div className="ms-auto flex items-center gap-2">
          <WorkspaceSwitcher />
          <Link href="/onboarding" className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-strong">
            Join
          </Link>
        </div>
      </Container>
    </header>
  );
}

/** The one place role complexity is exposed: startups, programs and funds the user belongs to. */
function WorkspaceSwitcher() {
  return (
    <details className="relative hidden sm:block">
      <summary className="cursor-pointer list-none rounded-md border border-line px-3 py-1.5 text-sm text-muted hover:bg-surface">
        Workspace: <span className="font-medium text-ink">Personal</span>
      </summary>
      <div className="absolute end-0 mt-1 w-56 rounded-md border border-line bg-white p-1 text-sm shadow-lg">
        <p className="px-2 py-1 text-xs text-muted">Demo workspaces</p>
        <Link href="/dashboard" className="block rounded px-2 py-1.5 hover:bg-surface">Personal</Link>
        <Link href="/s/raseed" className="block rounded px-2 py-1.5 hover:bg-surface">Raseed (startup)</Link>
        <Link href="/p/nile-launchpad" className="block rounded px-2 py-1.5 hover:bg-surface">Nile Launchpad (program)</Link>
      </div>
    </details>
  );
}
