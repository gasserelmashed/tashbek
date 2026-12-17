"use client";

import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

/**
 * The app-style back arrow: shown on inner pages (two or more levels deep, like a post or a company),
 * hidden on the main tabs. Goes back in history, or up one level when the page was opened directly.
 */
export function BackButton() {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations();
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length < 3) return null;
  const rtl = parts[0] === "ar";
  const Icon = rtl ? ChevronRight : ChevronLeft;
  const up = `/${parts.slice(0, -1).join("/")}`;
  return (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(up))}
      aria-label={t("common.back")}
      className="-ms-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-primary-soft active:bg-primary-soft"
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
}
