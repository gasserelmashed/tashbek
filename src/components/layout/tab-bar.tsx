"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Building2, CircleUserRound, LogIn, MessageSquare, Newspaper, Target } from "lucide-react";
import { cn } from "@/lib/cn";

const ICONS = { feed: Newspaper, opportunities: Target, companies: Building2, messages: MessageSquare, notifications: Bell, me: CircleUserRound, login: LogIn } as const;
type Tab = { href: string; label: string; icon: keyof typeof ICONS; badge?: number };

export function TabBar({ tabs, label }: { tabs: Tab[]; label: string }) {
  const path = usePathname();
  return (
    <>
      <div className="h-[calc(3.25rem+env(safe-area-inset-bottom))] shrink-0" aria-hidden="true" />
      <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[var(--app-width)] border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <ul className="flex">
          {tabs.map((tab) => {
            const Icon = ICONS[tab.icon];
            const active = path === tab.href || path.startsWith(`${tab.href}/`);
            return (
              <li key={tab.href} className="flex-1">
                <Link href={tab.href} aria-current={active ? "page" : undefined}
                  className={cn("relative flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 text-[0.65rem] transition-colors", active ? "font-bold text-ink" : "font-medium text-muted")}>
                  {active ? <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-ink" aria-hidden="true" /> : null}
                  <Icon className="size-[1.3rem]" strokeWidth={active ? 2.4 : 1.8} aria-hidden="true" />
                  <span>{tab.label}</span>
                  {tab.badge ? (
                    <span className="absolute top-1.5 start-1/2 ms-1.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[0.65rem] font-bold text-white ring-2 ring-surface">
                      {tab.badge > 9 ? "9+" : tab.badge}<span className="sr-only"> {label}</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
