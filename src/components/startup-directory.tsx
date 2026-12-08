"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ARCHETYPE, ARCHETYPES, COUNTRIES, COUNTRY, SECTOR, SECTORS, STAGE, STAGES, label } from "@/lib/taxonomy";
import type { Organization } from "@/lib/types";
import { Avatar, EmptyState, Pill, VerificationBadge } from "./ui";

type Filters = { q: string; sector: string; stage: string; country: string; need: string; verifiedOnly: boolean };
const EMPTY: Filters = { q: "", sector: "", stage: "", country: "", need: "", verifiedOnly: false };

export function StartupDirectory({ startups }: { startups: Organization[] }) {
  const [f, setF] = useState<Filters>(EMPTY);
  const [selected, setSelected] = useState<string | null>(startups[0]?.slug ?? null);

  const results = useMemo(
    () =>
      startups.filter(
        (s) =>
          (!f.q || `${s.name} ${s.tagline}`.toLowerCase().includes(f.q.toLowerCase())) &&
          (!f.sector || s.sector === f.sector) &&
          (!f.stage || s.stage === f.stage) &&
          (!f.country || s.country === f.country) &&
          (!f.need || s.needs?.includes(f.need)) &&
          (!f.verifiedOnly || s.verified),
      ),
    [startups, f],
  );
  const preview = results.find((s) => s.slug === selected) ?? results[0];

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr_320px]">
      <aside aria-label="Filters" className="space-y-4 text-sm">
        <input
          type="search"
          placeholder="Search startups"
          value={f.q}
          onChange={(e) => setF({ ...f, q: e.target.value })}
          className="w-full rounded-md border border-line px-3 py-2"
        />
        <Select label="Sector" value={f.sector} onChange={(v) => setF({ ...f, sector: v })} options={SECTORS} />
        <Select label="Stage" value={f.stage} onChange={(v) => setF({ ...f, stage: v })} options={STAGES} />
        <Select label="Country" value={f.country} onChange={(v) => setF({ ...f, country: v })} options={COUNTRIES} />
        <Select label="Looking for" value={f.need} onChange={(v) => setF({ ...f, need: v })} options={ARCHETYPES} />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.verifiedOnly} onChange={(e) => setF({ ...f, verifiedOnly: e.target.checked })} />
          Company verified only
        </label>
        <button onClick={() => setF(EMPTY)} className="text-xs text-muted underline">
          Clear filters
        </button>
      </aside>

      <section aria-label="Results">
        <p className="mb-3 text-sm text-muted">
          {results.length} {results.length === 1 ? "startup" : "startups"}
        </p>
        {results.length === 0 ? (
          <EmptyState
            title="No startups match these filters"
            body="Widen the stage or country first — a remote match on the right needs beats an empty list."
            action={{ href: "/opportunities", label: "Browse open roles instead" }}
          />
        ) : (
          <ul className="space-y-2">
            {results.map((s) => (
              <li key={s.slug}>
                <button
                  onClick={() => setSelected(s.slug)}
                  aria-pressed={preview?.slug === s.slug}
                  className={`flex w-full gap-3 rounded-lg border p-3 text-start transition ${preview?.slug === s.slug ? "border-accent bg-accent-soft/40" : "border-line bg-white hover:border-muted/40"}`}
                >
                  <Avatar name={s.name} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{s.name}</span>
                      <VerificationBadge companyVerified={s.verified} />
                    </span>
                    <span className="block text-sm text-muted">{s.tagline}</span>
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {s.sector && <Pill>{label(SECTOR, s.sector)}</Pill>}
                      {s.stage && <Pill>{label(STAGE, s.stage)}</Pill>}
                      <Pill>{label(COUNTRY, s.country)}</Pill>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <aside aria-label="Preview" className="hidden lg:block">
        {preview && (
          <div className="sticky top-20 rounded-lg border border-line bg-white p-4">
            <div className="flex items-center gap-3">
              <Avatar name={preview.name} size="lg" />
              <div>
                <p className="font-semibold">{preview.name}</p>
                <p className="text-xs text-muted">
                  {preview.city}, {label(COUNTRY, preview.country)} · founded {preview.founded}
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm">{preview.tagline}</p>
            <dl className="mt-3 space-y-1.5 text-sm">
              <Row k="Model" v={preview.model} />
              <Row k="Funding" v={preview.fundingStatus} />
              <Row k="Traction" v={preview.traction} />
              <Row k="Needs" v={preview.needs?.map((n) => label(ARCHETYPE, n)).join(", ")} />
            </dl>
            <Link href={`/startup/${preview.slug}`} className="mt-4 inline-block text-sm font-medium text-accent">
              Open full profile <span className="icon-directional inline-block">→</span>
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}

function Row({ k, v }: { k: string; v?: string }) {
  if (!v) return null;
  return (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0 text-muted">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function Select({ label: l, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { id: string; label: string }[] }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted">{l}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border border-line bg-white px-2 py-1.5">
        <option value="">Any</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
