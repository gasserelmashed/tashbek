"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Tables show as stacked rows in the app layout (see globals.css). This copies each column's header
 * onto its cells as data-label, so every value keeps its label once the row is stacked.
 */
export function AppTables() {
  const pathname = usePathname();
  useEffect(() => {
    const main = document.getElementById("main");
    if (!main) return;
    const label = () => {
      main.querySelectorAll("table").forEach((table) => {
        const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "");
        if (!heads.length) return;
        table.querySelectorAll("tbody tr").forEach((tr) => {
          [...tr.children].forEach((cell, i) => {
            const text = heads[i];
            if (text && cell.tagName === "TD" && cell.getAttribute("data-label") !== text) cell.setAttribute("data-label", text);
          });
        });
      });
    };
    label();
    const observer = new MutationObserver(label);
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [pathname]);
  return null;
}
