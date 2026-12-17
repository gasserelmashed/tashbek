import { SlidersHorizontal } from "lucide-react";

/** App-style filters: a pill that opens the filter fields, instead of a wide form always on screen. */
export function FilterSheet({ label, active, children }: { label: string; active?: boolean; children: React.ReactNode }) {
  return (
    <details className="group mb-4" open={active || undefined}>
      <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:border-ink group-open:border-ink [&::-webkit-details-marker]:hidden">
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        {label}
        {active ? <span className="size-2 rounded-full bg-ink" aria-hidden="true" /> : null}
      </summary>
      <div className="mt-3 rounded-2xl border border-line bg-surface p-4">{children}</div>
    </details>
  );
}
