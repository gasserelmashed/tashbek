"use client";
import { useMemo, useState } from "react";
import { COMMITMENTS, OPPORTUNITY_TYPES, SECTORS } from "@/lib/taxonomy";
import type { Opportunity, Organization } from "@/lib/types";
import { OpportunityCard } from "./opportunity-card";
import { EmptyState } from "./ui";

export function OpportunityList({ opps, orgs }: { opps: Opportunity[]; orgs: Organization[] }) {
  const [type, setType] = useState("");
  const [sector, setSector] = useState("");
  const [commitment, setCommitment] = useState("");
  const [cashOnly, setCashOnly] = useState(false);
  const [remote, setRemote] = useState(false);
  const [sort, setSort] = useState<"new" | "closing" | "equity">("new");
  const orgOf = (s: string) => orgs.find((o) => o.slug === s)!;

  const results = useMemo(() => {
    const r = opps.filter((o) => {
      const org = orgOf(o.orgSlug);
      return (
        (!type || o.type === type) &&
        (!sector || org.sector === sector) &&
        (!commitment || o.terms.commitment === commitment) &&
        (!cashOnly || !!o.terms.cashComponent) &&
        (!remote || o.remoteOk)
      );
    });
    return r.sort((a, b) =>
      sort === "new" ? a.postedDaysAgo - b.postedDaysAgo : sort === "closing" ? a.expiresInDays - b.expiresInDays : b.terms.equityMax - a.terms.equityMax,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opps, type, sector, commitment, cashOnly, remote, sort]);

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <aside aria-label="Filters" className="space-y-4 text-sm">
        <fieldset>
          <legend className="mb-1 text-xs font-medium text-muted">Type</legend>
          <div className="flex flex-wrap gap-1.5 lg:flex-col lg:items-start">
            <Chip active={!type} onClick={() => setType("")}>All</Chip>
            {OPPORTUNITY_TYPES.map((t) => (
              <Chip key={t.id} active={type === t.id} onClick={() => setType(t.id)}>
                {t.label}
              </Chip>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Sector</span>
          <select value={sector} onChange={(e) => setSector(e.target.value)} className="w-full rounded-md border border-line bg-white px-2 py-1.5">
            <option value="">Any</option>
            {SECTORS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Commitment</span>
          <select value={commitment} onChange={(e) => setCommitment(e.target.value)} className="w-full rounded-md border border-line bg-white px-2 py-1.5">
            <option value="">Any</option>
            {COMMITMENTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={cashOnly} onChange={(e) => setCashOnly(e.target.checked)} /> Has a cash component
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={remote} onChange={(e) => setRemote(e.target.checked)} /> Remote OK
        </label>
      </aside>
      <section aria-label="Opportunities">
        <div className="mb-3 flex items-center justify-between text-sm">
          <p className="text-muted">{results.length} open</p>
          <label className="flex items-center gap-2 text-muted">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="rounded-md border border-line bg-white px-2 py-1 text-ink">
              <option value="new">Newest</option>
              <option value="closing">Closing soon</option>
              <option value="equity">Highest equity</option>
            </select>
          </label>
        </div>
        {results.length ? (
          <div className="space-y-3">
            {results.map((o) => <OpportunityCard key={o.id} opp={o} org={orgOf(o.orgSlug)} />)}
          </div>
        ) : (
          <EmptyState title="Nothing matches these filters" body="Try removing the cash or remote filter — they rule out the most roles." />
        )}
      </section>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={`rounded-full border px-2.5 py-1 text-xs ${active ? "border-accent bg-accent-soft font-medium text-accent-strong" : "border-line text-muted hover:text-ink"}`}>
      {children}
    </button>
  );
}
