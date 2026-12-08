"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { publishOpportunity } from "@/app/actions";
import { ARCHETYPES, COMMITMENTS, COMPENSATION, COUNTRIES, OPPORTUNITY_TYPES, SECTORS, SKILLS, STAGES } from "@/lib/taxonomy";
import type { Opportunity, OpportunityTerms, OpportunityType, Stage } from "@/lib/types";
import { fmtPct } from "@/lib/matching";

const DRAFT_KEY = "tashbek:opportunity-draft";
const STEPS = ["Type", "Role", "Terms", "Disclosure", "Review"] as const;

interface Draft {
  type: OpportunityType | "";
  title: string;
  archetype: string;
  summary: string;
  skills: string[];
  terms: Partial<OpportunityTerms> & { hasCash?: boolean };
  gatedDetail: string;
  remoteOk: boolean;
  questions: string[];
  orgSlug: string;
  startup: { name: string; tagline: string; country: string; city: string; sector: string; stage: Stage | "" };
}

const EMPTY: Draft = {
  type: "",
  title: "",
  archetype: "",
  summary: "",
  skills: [],
  terms: { vestingMonths: 48, cliffMonths: 12 },
  gatedDetail: "",
  remoteOk: false,
  questions: ["", ""],
  orgSlug: "",
  startup: { name: "", tagline: "", country: "", city: "", sector: "", stage: "" },
};

/** Mirrors the database CHECK: an opportunity cannot publish without a complete terms payload. */
export function termsComplete(t: Draft["terms"]): t is OpportunityTerms & { hasCash?: boolean } {
  return (
    typeof t.equityMin === "number" &&
    typeof t.equityMax === "number" &&
    t.equityMin >= 0 &&
    t.equityMax >= t.equityMin &&
    typeof t.vestingMonths === "number" &&
    typeof t.cliffMonths === "number" &&
    typeof t.hoursPerWeek === "number" &&
    t.hoursPerWeek > 0 &&
    !!t.commitment &&
    !!t.compensation &&
    (t.hasCash === false || (t.hasCash === true && !!t.cashComponent))
  );
}

export function OpportunityComposer({ comparables, myStartups }: { comparables: Opportunity[]; myStartups: { slug: string; name: string }[] }) {
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(EMPTY);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const orgSlug = d.orgSlug || myStartups[0]?.slug || "";
  const st = d.startup;
  const startupReady = myStartups.length > 0 ? !!orgSlug : st.name.trim().length > 1 && !!st.country && !!st.sector && !!st.stage;

  // Restore draft once on mount.
  useEffect(() => {
    const raw = localStorage.getItem(DRAFT_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (raw) setD({ ...EMPTY, ...JSON.parse(raw) });
  }, []);
  // Autosave on every change.
  useEffect(() => {
    if (d === EMPTY) return;
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  }, [d]);

  const setTerms = (patch: Partial<Draft["terms"]>) => setD({ ...d, terms: { ...d.terms, ...patch } });
  const canNext = [
    !!d.type,
    d.title.trim().length > 8 && !!d.archetype && d.summary.trim().length > 40,
    termsComplete(d.terms),
    true,
    termsComplete(d.terms) && startupReady,
  ][step];

  const comps = comparables.filter((o) => o.archetype === d.archetype && o.type !== "program");

  return (
    <div className="grid gap-8 lg:grid-cols-[200px_1fr]">
      <ol aria-label="Progress" className="flex gap-2 overflow-x-auto text-sm lg:flex-col">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              onClick={() => i <= step && setStep(i)}
              aria-current={i === step ? "step" : undefined}
              className={`flex items-center gap-2 whitespace-nowrap rounded-md px-2 py-1.5 ${i === step ? "bg-surface font-medium" : i < step ? "text-ink" : "text-muted"}`}
            >
              <span className={`inline-flex size-5 items-center justify-center rounded-full text-xs ${i < step ? "bg-accent text-white" : "border border-line"}`}>{i + 1}</span>
              {s}
              {s === "Terms" && <span className="text-xs text-warn">required</span>}
            </button>
          </li>
        ))}
        <li className="hidden pt-2 text-xs text-muted lg:block">{savedAt ? `Draft saved ${savedAt}` : "Drafts save automatically"}</li>
      </ol>

      <div className="max-w-2xl">
        {step === 0 && (
          <fieldset>
            <legend className="text-lg font-semibold">What are you looking for?</legend>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {OPPORTUNITY_TYPES.filter((t) => t.id !== "program").map((t) => (
                <label key={t.id} className={`cursor-pointer rounded-lg border p-4 ${d.type === t.id ? "border-accent bg-accent-soft/40" : "border-line"}`}>
                  <input type="radio" name="type" className="sr-only" checked={d.type === t.id} onChange={() => setD({ ...d, type: t.id })} />
                  <span className="block font-medium">{t.label}</span>
                  <span className="block text-sm text-muted">{t.blurb}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Describe the role</h2>
            <Field label="Title">
              <input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} className="input" placeholder="Technical co-founder to own the forecasting engine" />
            </Field>
            <Field label="Role archetype">
              <select value={d.archetype} onChange={(e) => setD({ ...d, archetype: e.target.value })} className="input">
                <option value="">Choose…</option>
                {ARCHETYPES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </Field>
            <Field label="Public summary" hint="Everyone can see this. Keep sensitive detail for the next-but-one step.">
              <textarea rows={4} value={d.summary} onChange={(e) => setD({ ...d, summary: e.target.value })} className="input" />
            </Field>
            <Field label="Skills needed">
              <div className="flex flex-wrap gap-1.5">
                {SKILLS.map((s) => {
                  const on = d.skills.includes(s.id);
                  return (
                    <button
                      type="button"
                      key={s.id}
                      aria-pressed={on}
                      onClick={() => setD({ ...d, skills: on ? d.skills.filter((x) => x !== s.id) : [...d.skills, s.id] })}
                      className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-accent bg-accent-soft text-accent-strong" : "border-line text-muted"}`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={d.remoteOk} onChange={(e) => setD({ ...d, remoteOk: e.target.checked })} /> Remote is OK
            </label>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Terms</h2>
              <p className="text-sm text-muted">Listings with terms get answers from people who already agree with them. This is what keeps your inbox useful.</p>
            </div>
            {comps.length > 0 && (
              <div className="rounded-md bg-surface p-3 text-sm">
                <p className="font-medium">Comparable roles on Tashbek</p>
                <ul className="mt-1 text-muted">
                  {comps.slice(0, 4).map((c) => (
                    <li key={c.id}>
                      {fmtPct(c.terms.equityMin)}–{fmtPct(c.terms.equityMax)} · {c.terms.hoursPerWeek}h/wk · {c.terms.cashComponent ? "with cash" : "equity only"}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Equity from (%)">
                <input type="number" min={0} max={100} step={0.25} value={d.terms.equityMin ?? ""} onChange={(e) => setTerms({ equityMin: num(e.target.value) })} className="input" />
              </Field>
              <Field label="Equity to (%)">
                <input type="number" min={0} max={100} step={0.25} value={d.terms.equityMax ?? ""} onChange={(e) => setTerms({ equityMax: num(e.target.value) })} className="input" />
              </Field>
              <Field label="Vesting (months)">
                <input type="number" min={0} value={d.terms.vestingMonths ?? ""} onChange={(e) => setTerms({ vestingMonths: num(e.target.value) })} className="input" />
              </Field>
              <Field label="Cliff (months)">
                <input type="number" min={0} value={d.terms.cliffMonths ?? ""} onChange={(e) => setTerms({ cliffMonths: num(e.target.value) })} className="input" />
              </Field>
              <Field label="Hours per week">
                <input type="number" min={1} value={d.terms.hoursPerWeek ?? ""} onChange={(e) => setTerms({ hoursPerWeek: num(e.target.value) })} className="input" />
              </Field>
              <Field label="Commitment">
                <select value={d.terms.commitment ?? ""} onChange={(e) => setTerms({ commitment: e.target.value as OpportunityTerms["commitment"] })} className="input">
                  <option value="">Choose…</option>
                  {COMMITMENTS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </Field>
              <Field label="Compensation shape">
                <select value={d.terms.compensation ?? ""} onChange={(e) => setTerms({ compensation: e.target.value as OpportunityTerms["compensation"] })} className="input">
                  <option value="">Choose…</option>
                  {COMPENSATION.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </Field>
              <Field label="Any cash?">
                <select
                  value={d.terms.hasCash === undefined ? "" : d.terms.hasCash ? "yes" : "no"}
                  onChange={(e) => setTerms({ hasCash: e.target.value === "yes", cashComponent: e.target.value === "yes" ? d.terms.cashComponent : null })}
                  className="input"
                >
                  <option value="">Choose…</option>
                  <option value="no">No cash</option>
                  <option value="yes">Yes</option>
                </select>
              </Field>
            </div>
            {d.terms.hasCash && (
              <Field label="Describe the cash component">
                <input value={d.terms.cashComponent ?? ""} onChange={(e) => setTerms({ cashComponent: e.target.value })} className="input" placeholder="EGP 8,000 / month stipend after pre-seed" />
              </Field>
            )}
            {!termsComplete(d.terms) && <p className="text-sm text-warn">Fill every field to continue. A listing without terms does not publish.</p>}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">What stays private?</h2>
            <p className="text-sm text-muted">
              This is released only to people whose intro request you accept. They acknowledge confidentiality first, and you can see who opened it.
            </p>
            <Field label="Gated detail (optional)">
              <textarea rows={5} value={d.gatedDetail} onChange={(e) => setD({ ...d, gatedDetail: e.target.value })} className="input" placeholder="Metrics, customer names, term sheets, the data room link…" />
            </Field>
            {d.questions.map((q, i) => (
              <Field key={i} label={`Screening question ${i + 1} (optional)`}>
                <input value={q} onChange={(e) => setD({ ...d, questions: d.questions.map((x, j) => (j === i ? e.target.value : x)) })} className="input" placeholder={i === 0 ? "What is the largest system you have shipped alone?" : ""} />
              </Field>
            ))}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <h2 className="text-lg font-semibold">Review</h2>
            <dl className="divide-y divide-line rounded-lg border border-line text-sm">
              <Row k="Type" v={OPPORTUNITY_TYPES.find((t) => t.id === d.type)?.label} />
              <Row k="Title" v={d.title} />
              <Row k="Equity" v={`${fmtPct(d.terms.equityMin ?? 0)}–${fmtPct(d.terms.equityMax ?? 0)}`} />
              <Row k="Vesting" v={`${d.terms.vestingMonths} months, ${d.terms.cliffMonths}-month cliff`} />
              <Row k="Cash" v={d.terms.cashComponent || "None"} />
              <Row k="Hours" v={`${d.terms.hoursPerWeek} per week`} />
              <Row k="Private detail" v={d.gatedDetail ? "Yes, gated" : "None"} />
            </dl>
            {myStartups.length > 1 && (
              <Field label="Posting for">
                <select value={orgSlug} onChange={(e) => setD({ ...d, orgSlug: e.target.value })} className="input">
                  {myStartups.map((m) => <option key={m.slug} value={m.slug}>{m.name}</option>)}
                </select>
              </Field>
            )}
            {myStartups.length === 1 && <p className="text-sm">Posting for <span className="font-medium">{myStartups[0].name}</span></p>}
            {myStartups.length === 0 && (
              <fieldset className="space-y-3 rounded-lg border border-line p-4">
                <legend className="px-1 text-sm font-semibold">Your startup</legend>
                <p className="text-xs text-muted">Opportunities belong to a startup, not a person. This creates its public profile with you as founder.</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Name"><input value={st.name} onChange={(e) => setD({ ...d, startup: { ...st, name: e.target.value } })} className="input" /></Field>
                  <Field label="One-line pitch"><input value={st.tagline} onChange={(e) => setD({ ...d, startup: { ...st, tagline: e.target.value } })} className="input" /></Field>
                  <Field label="Country">
                    <select value={st.country} onChange={(e) => setD({ ...d, startup: { ...st, country: e.target.value } })} className="input">
                      <option value="">Choose…</option>
                      {COUNTRIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </Field>
                  <Field label="City"><input value={st.city} onChange={(e) => setD({ ...d, startup: { ...st, city: e.target.value } })} className="input" /></Field>
                  <Field label="Sector">
                    <select value={st.sector} onChange={(e) => setD({ ...d, startup: { ...st, sector: e.target.value } })} className="input">
                      <option value="">Choose…</option>
                      {SECTORS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Stage">
                    <select value={st.stage} onChange={(e) => setD({ ...d, startup: { ...st, stage: e.target.value as Stage } })} className="input">
                      <option value="">Choose…</option>
                      {STAGES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </Field>
                </div>
              </fieldset>
            )}
            <p className="text-xs text-muted">Listings close automatically after 30 days, or after 14 days without activity. Declining an applicant requires a reason, which they receive.</p>
          </div>
        )}

        {error && <p role="alert" className="mt-6 text-sm text-warn">{error}</p>}
        <div className="mt-8 flex items-center justify-between">
          <button onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0} className="rounded-md border border-line px-4 py-2 text-sm disabled:opacity-40">
            Back
          </button>
          {step < STEPS.length - 1 ? (
            <button onClick={() => setStep(step + 1)} disabled={!canNext} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
              Continue
            </button>
          ) : (
            <button
              onClick={() =>
                start(async () => {
                  setError(null);
                  const res = await publishOpportunity({
                    orgSlug: myStartups.length ? orgSlug : null,
                    newStartup: myStartups.length ? null : { ...st, stage: st.stage as Stage },
                    type: d.type as OpportunityType,
                    title: d.title,
                    archetype: d.archetype,
                    summary: d.summary,
                    skills: d.skills,
                    remoteOk: d.remoteOk,
                    terms: d.terms as OpportunityTerms,
                    gatedDetail: d.gatedDetail,
                    questions: d.questions,
                  });
                  if (res.error) return setError(res.error);
                  localStorage.removeItem(DRAFT_KEY);
                  router.push(`/opportunities/${res.id}`);
                })
              }
              disabled={!canNext || pending}
              className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {pending ? "Publishing…" : "Publish"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const num = (v: string) => (v === "" ? undefined : Number(v));

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

function Row({ k, v }: { k: string; v?: string }) {
  return (
    <div className="flex justify-between gap-4 px-3 py-2">
      <dt className="text-muted">{k}</dt>
      <dd className="text-end font-medium">{v || "—"}</dd>
    </div>
  );
}
