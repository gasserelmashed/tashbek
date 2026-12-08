import { COMMITMENT, COMP, label } from "@/lib/taxonomy";
import { fmtPct } from "@/lib/matching";
import type { OpportunityTerms } from "@/lib/types";

/** Terms are always visible: on every card, not just the detail page. */
export function TermsInline({ terms }: { terms: OpportunityTerms }) {
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      <Term k="Equity" v={terms.equityMin === terms.equityMax ? fmtPct(terms.equityMin) : `${fmtPct(terms.equityMin)}–${fmtPct(terms.equityMax)}`} strong />
      <Term k="Cash" v={terms.cashComponent ? "Yes" : "None"} />
      <Term k="Commitment" v={`${label(COMMITMENT, terms.commitment)} · ${terms.hoursPerWeek}h/wk`} />
      {terms.vestingMonths > 0 && <Term k="Vesting" v={`${terms.vestingMonths}mo, ${terms.cliffMonths}mo cliff`} />}
    </dl>
  );
}

function Term({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex gap-1">
      <dt className="text-muted">{k}</dt>
      <dd className={strong ? "font-semibold text-ink" : "text-ink"}>{v}</dd>
    </div>
  );
}

export function TermsTable({ terms }: { terms: OpportunityTerms }) {
  const rows: [string, string][] = [
    ["Equity range", terms.equityMin === terms.equityMax ? fmtPct(terms.equityMin) : `${fmtPct(terms.equityMin)} – ${fmtPct(terms.equityMax)}`],
    ["Compensation", label(COMP, terms.compensation)],
    ["Cash component", terms.cashComponent ?? "None"],
    ["Vesting", terms.vestingMonths ? `${terms.vestingMonths} months` : "Not applicable"],
    ["Cliff", terms.vestingMonths ? `${terms.cliffMonths} months` : "Not applicable"],
    ["Commitment", `${label(COMMITMENT, terms.commitment)}, ${terms.hoursPerWeek} hours a week`],
  ];
  return (
    <dl className="divide-y divide-line text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 py-2">
          <dt className="text-muted">{k}</dt>
          <dd className="text-end font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
