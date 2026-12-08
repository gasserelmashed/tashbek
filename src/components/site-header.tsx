import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions";
import { catalog, getViewer } from "@/lib/data";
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
          <Suspense fallback={<JoinLinks />}>
            <UserMenu />
          </Suspense>
        </div>
      </Container>
    </header>
  );
}

function JoinLinks() {
  return (
    <>
      <Link href="/login" className="hidden rounded-md px-3 py-1.5 text-sm text-muted hover:bg-surface sm:block">Sign in</Link>
      <Link href="/login?mode=up" className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-strong">Join</Link>
    </>
  );
}

async function UserMenu() {
  const viewer = await getViewer();
  if (!viewer) return <JoinLinks />;
  const { organizations } = await catalog();
  const mine = viewer.handle ? organizations.filter((o) => o.team.some((m) => m.handle === viewer.handle)) : [];
  return (
    <details className="relative">
      <summary className="cursor-pointer list-none rounded-md border border-line px-3 py-1.5 text-sm hover:bg-surface">
        <span className="font-medium">{viewer.name?.split(" ")[0] ?? "Account"}</span>
      </summary>
      <div className="absolute end-0 mt-1 w-60 rounded-md border border-line bg-white p-1 text-sm shadow-lg">
        <p className="truncate px-2 py-1 text-xs text-muted">{viewer.email}</p>
        {viewer.handle ? (
          <Link href={`/u/${viewer.handle}`} className="block rounded px-2 py-1.5 hover:bg-surface">Your profile</Link>
        ) : (
          <Link href="/onboarding" className="block rounded px-2 py-1.5 font-medium text-accent hover:bg-surface">Finish your profile</Link>
        )}
        <Link href="/onboarding" className="block rounded px-2 py-1.5 hover:bg-surface">Edit roles and terms</Link>
        {mine.length > 0 && <p className="mt-1 border-t border-line px-2 pb-1 pt-2 text-xs text-muted">Workspaces</p>}
        {mine.map((o) => (
          <Link key={o.slug} href={o.type === "startup" ? `/s/${o.slug}` : `/p/${o.slug}`} className="block rounded px-2 py-1.5 hover:bg-surface">{o.name}</Link>
        ))}
        <form action={signOut} className="mt-1 border-t border-line pt-1">
          <button className="w-full rounded px-2 py-1.5 text-start hover:bg-surface">Sign out</button>
        </form>
      </div>
    </details>
  );
}
