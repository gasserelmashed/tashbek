"use client";
import Link from "next/link";
import { useState } from "react";
import type { MatchResult } from "@/lib/matching";
import { compatibilityReport } from "@/lib/matching";
import type { Person } from "@/lib/types";
import { TermsInline } from "./terms-block";
import { Avatar, EmptyState, Pill, VerificationBadge } from "./ui";

const NOT_INTERESTED = ["Terms don't fit", "Wrong sector", "Too early", "Not enough time", "Other"];

export function MatchList({ builders, matches, founders, demo }: { builders: Person[]; matches: Record<string, MatchResult[]>; founders: Record<string, Person | undefined>; demo: boolean }) {
  const [viewer, setViewer] = useState(builders[0].handle);
  const [hidden, setHidden] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState<string | null>(null);
  const me = builders.find((b) => b.handle === viewer)!;
  const list = (matches[viewer] ?? []).filter((m) => !hidden[m.opportunity.id]);

  return (
    <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
      <aside className="space-y-3 text-sm">
        {demo && (
          <>
            <p className="rounded-md bg-accent-soft p-2 text-xs text-accent-strong">
              <Link href="/onboarding" className="font-medium underline">Set your terms</Link> to see your own matches. Until then, explore as an example builder.
            </p>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">View as</span>
              <select value={viewer} onChange={(e) => setViewer(e.target.value)} className="input">
                {builders.map((b) => <option key={b.handle} value={b.handle}>{b.name}</option>)}
              </select>
            </label>
          </>
        )}
        <div className="rounded-lg border border-line p-3">
          <p className="font-medium">{me.name}</p>
          <p className="text-xs text-muted">{me.headline}</p>
          {me.terms && (
            <p className="mt-2 text-xs">
              Wants {me.terms.equityMin}–{me.terms.equityMax}% · {me.terms.hoursPerWeek}h/wk · {me.terms.needsCash ? "needs some cash" : "no cash needed"}
            </p>
          )}
        </div>
        <p className="text-xs text-muted">
          Suggestions are recomputed nightly and whenever your terms change. Paid placement never appears here.
        </p>
      </aside>

      <section aria-label="Suggested matches">
        {list.length === 0 ? (
          <EmptyState
            title="No roles fit these terms yet"
            body="Your terms rule everything out right now. Widening your stage preference or allowing remote roles usually opens the most."
            action={{ href: "/opportunities", label: "Browse all opportunities" }}
          />
        ) : (
          <ul className="space-y-3">
            {list.map((m) => {
              const founder = founders[m.org.slug];
              const report = m.opportunity.type === "co-founder" && founder ? compatibilityReport(me, founder) : null;
              return (
                <li key={m.opportunity.id} className="rounded-lg border border-line bg-white p-4">
                  <div className="flex items-start gap-3">
                    <Avatar name={m.org.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium text-ink">{m.org.name}</span>
                        <VerificationBadge companyVerified={m.org.verified} />
                        <span className="ms-auto rounded bg-surface px-1.5 py-0.5 font-semibold text-ink">Fit {m.score}</span>
                      </div>
                      <Link href={`/opportunities/${m.opportunity.id}`} className="mt-1 block font-semibold hover:underline">
                        {m.opportunity.title}
                      </Link>
                      <ul className="mt-2 space-y-0.5 text-sm">
                        {m.reasons.map((r) => (
                          <li key={r} className="flex gap-2">
                            <span aria-hidden className="text-accent">✓</span>
                            {r}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 rounded-md bg-surface px-3 py-2">
                        <TermsInline terms={m.opportunity.terms} />
                      </div>
                      {report && (
                        <details className="mt-3 text-sm">
                          <summary className="cursor-pointer text-accent">Compatibility with {founder!.name} — shown to both sides after an accepted intro</summary>
                          <table className="mt-2 w-full text-xs">
                            <thead className="text-muted">
                              <tr><th className="py-1 text-start font-medium" /><th className="py-1 text-start font-medium">You</th><th className="py-1 text-start font-medium">{founder!.name.split(" ")[0]}</th></tr>
                            </thead>
                            <tbody>
                              {report.map((r) => (
                                <tr key={r.label} className={r.diverges ? "bg-warn-soft" : ""}>
                                  <td className="py-1 pe-2 text-muted">{r.label}</td>
                                  <td className="py-1">{r.a}</td>
                                  <td className="py-1">{r.b}{r.diverges && <span className="ms-2 text-warn">talk about this</span>}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </details>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Link href={`/opportunities/${m.opportunity.id}`} className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-strong">
                          Request intro
                        </Link>
                        <button
                          onClick={() => setSaved((s) => { const n = new Set(s); if (n.has(m.opportunity.id)) n.delete(m.opportunity.id); else n.add(m.opportunity.id); return n; })}
                          className="rounded-md border border-line px-3 py-1.5 text-sm"
                        >
                          {saved.has(m.opportunity.id) ? "Saved" : "Save"}
                        </button>
                        <button onClick={() => setAsking(m.opportunity.id)} className="rounded-md px-3 py-1.5 text-sm text-muted hover:bg-surface">
                          Not interested
                        </button>
                      </div>
                      {asking === m.opportunity.id && (
                        <div className="mt-3 rounded-md border border-line p-3 text-sm">
                          <p className="text-muted">What&apos;s off? (optional — it improves your next suggestions)</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {NOT_INTERESTED.map((r) => (
                              <button key={r} onClick={() => { setHidden({ ...hidden, [m.opportunity.id]: r }); setAsking(null); }}>
                                <Pill>{r}</Pill>
                              </button>
                            ))}
                            <button onClick={() => { setHidden({ ...hidden, [m.opportunity.id]: "skipped" }); setAsking(null); }} className="text-xs text-muted underline">
                              Skip
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
