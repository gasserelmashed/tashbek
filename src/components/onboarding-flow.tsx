"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveOnboarding } from "@/app/actions";
import { SEGMENT, SEGMENTS } from "@/lib/segments";
import { ARCHETYPES, COMMITMENTS, COMPENSATION, COUNTRIES, SECTORS, SKILLS } from "@/lib/taxonomy";
import type { CompensationShape, Commitment, PersonTerms, RoleFacet } from "@/lib/types";


export interface OnboardingState {
  name: string;
  archetype: string;
  compensation: CompensationShape[];
  headline: string;
  country: string;
  skills: string[];
  sectors: string[];
  facets: RoleFacet[];
  hours: string;
  equityMin: string;
  equityMax: string;
  needsCash: "" | "yes" | "no";
  commitment: string;
  start: string;
}

// What each field buys in matching accuracy — why people fill forms in.
const WEIGHTS: [keyof OnboardingState, number, string][] = [
  ["name", 5, "Name"],
  ["headline", 5, "Headline"],
  ["country", 10, "Location filters out roles you can't do"],
  ["skills", 20, "Skills drive most of the ranking"],
  ["sectors", 10, "Sectors break ties"],
  ["facets", 10, "Roles decide which suggestions you get"],
  ["hours", 10, "Hours rule out mismatched commitments"],
  ["equityMin", 10, "Equity range is a hard filter"],
  ["needsCash", 10, "Cash need is a hard filter"],
  ["commitment", 5, "Commitment level"],
  ["start", 5, "Start date"],
];

const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : !!v);
const THRESHOLD = 70;

export function OnboardingFlow({ initial, primary }: { initial: OnboardingState; primary: RoleFacet | null }) {
  const [step, setStep] = useState(0);
  const [s, setS] = useState<OnboardingState>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const seeking = s.facets.some((f) => SEGMENT[f].needsTerms);
  const lead = primary && s.facets.includes(primary) ? primary : s.facets[0];
  const dest = lead ? SEGMENT[lead].next : "/dashboard";
  const finishLabel = { founder: "Save and post your first role", builder: "Save and see your matches", advisor: "Save and see your matches", investor: "Save and browse startups", program_staff: "Save and set up your program" }[lead ?? "builder"];
  // Skills only matter for people who build or post roles; investors and programs skip them.
  const buildsOrPosts = seeking || s.facets.includes("founder");
  const fields = WEIGHTS.filter(([k]) => (seeking || !["hours", "equityMin", "needsCash", "commitment", "start"].includes(k)) && (buildsOrPosts || k !== "skills"));
  const total = fields.reduce((a, [, w]) => a + w, 0);
  const score = Math.round((fields.reduce((a, [k, w]) => a + (filled(s[k]) ? w : 0), 0) / total) * 100);
  const missing = fields.filter(([k]) => !filled(s[k])).slice(0, 2);
  const toggle = <K extends "skills" | "sectors" | "facets" | "compensation">(k: K, v: OnboardingState[K][number]) =>
    setS({ ...s, [k]: (s[k] as string[]).includes(v) ? (s[k] as string[]).filter((x) => x !== v) : [...(s[k] as string[]), v] });

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_260px]">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-muted">Step {step + 1} of 3</p>
        {step === 0 && (
          <div className="mt-2 space-y-4">
            <h2 className="text-xl font-semibold">Who you are and what you do</h2>
            <F label="Full name"><input className="input" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></F>
            <F label="Headline"><input className="input" placeholder="Backend engineer who ships alone" value={s.headline} onChange={(e) => setS({ ...s, headline: e.target.value })} /></F>
            <F label="Where you're based">
              <select className="input" value={s.country} onChange={(e) => setS({ ...s, country: e.target.value })}>
                <option value="">Choose…</option>
                {COUNTRIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </F>
            {(buildsOrPosts || s.facets.length === 0) && (
              <F label="Skills">
                <div className="flex flex-wrap gap-1.5">
                  {SKILLS.map((k) => <Tag key={k.id} on={s.skills.includes(k.id)} onClick={() => toggle("skills", k.id)}>{k.label}</Tag>)}
                </div>
              </F>
            )}
            <F label="Sectors you care about">
              <div className="flex flex-wrap gap-1.5">
                {SECTORS.map((k) => <Tag key={k.id} on={s.sectors.includes(k.id)} onClick={() => toggle("sectors", k.id)}>{k.label}</Tag>)}
              </div>
            </F>
          </div>
        )}
        {step === 1 && (
          <fieldset className="mt-2">
            <legend className="text-xl font-semibold">What are you here for?</legend>
            <p className="mt-1 text-sm text-muted">Pick as many as apply. One account holds them all — you can add more later.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {SEGMENTS.map((f) => (
                <label key={f.id} className={`cursor-pointer rounded-lg border p-4 ${s.facets.includes(f.id) ? "border-accent bg-accent-soft/40" : "border-line"}`}>
                  <input type="checkbox" className="sr-only" checked={s.facets.includes(f.id)} onChange={() => toggle("facets", f.id)} />
                  <span className="block font-medium">{f.prompt}</span>
                  <span className="block text-sm text-muted">{f.blurb}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {step === 2 && (
          <div className="mt-2 space-y-4">
            <h2 className="text-xl font-semibold">{seeking ? "So we only show you things that fit" : "Almost done"}</h2>
            {seeking ? (
              <div className="grid grid-cols-2 gap-3">
                <F label="Hours per week you can give"><input type="number" className="input" value={s.hours} onChange={(e) => setS({ ...s, hours: e.target.value })} /></F>
                <F label="Commitment">
                  <select className="input" value={s.commitment} onChange={(e) => setS({ ...s, commitment: e.target.value })}>
                    <option value="">Choose…</option>
                    {COMMITMENTS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </F>
                <F label="Equity expectation from (%)"><input type="number" step={0.25} className="input" value={s.equityMin} onChange={(e) => setS({ ...s, equityMin: e.target.value })} /></F>
                <F label="to (%)"><input type="number" step={0.25} className="input" value={s.equityMax} onChange={(e) => setS({ ...s, equityMax: e.target.value })} /></F>
                <F label="Do you need some cash?">
                  <select className="input" value={s.needsCash} onChange={(e) => setS({ ...s, needsCash: e.target.value as OnboardingState["needsCash"] })}>
                    <option value="">Choose…</option>
                    <option value="no">No, equity only is fine</option>
                    <option value="yes">Yes, some cash</option>
                  </select>
                </F>
                <F label="Earliest start"><input type="date" className="input" value={s.start} onChange={(e) => setS({ ...s, start: e.target.value })} /></F>
                <F label="Role you want">
                  <select className="input" value={s.archetype} onChange={(e) => setS({ ...s, archetype: e.target.value })}>
                    <option value="">Choose…</option>
                    {ARCHETYPES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                  </select>
                </F>
                <div className="col-span-2">
                  <F label="Open to">
                    <div className="flex flex-wrap gap-1.5">
                      {COMPENSATION.map((c) => <Tag key={c.id} on={s.compensation.includes(c.id)} onClick={() => toggle("compensation", c.id)}>{c.label}</Tag>)}
                    </div>
                  </F>
                </div>
              </div>
            ) : (
              <p className="max-w-xl text-sm text-muted">
                {lead === "founder"
                  ? "No personal terms to set. You'll set equity, vesting, cash and hours on each role you post — that's next."
                  : lead === "investor"
                    ? "No terms to set. Investor tools are a directory for now: follow startups and see their milestones, with no deal mechanics on the platform."
                    : lead === "program_staff"
                      ? "No terms to set. Program consoles open with design partners first; we'll be in touch to set yours up."
                      : "You're not looking to join a startup, so there are no personal terms to set."}
              </p>
            )}
          </div>
        )}
        {error && <p role="alert" className="mt-6 text-sm text-warn">{error}</p>}
        <div className="mt-8 flex justify-between">
          <button onClick={() => setStep(step - 1)} disabled={step === 0} className="rounded-md border border-line px-4 py-2 text-sm disabled:opacity-40">Back</button>
          {step < 2 ? (
            <button onClick={() => setStep(step + 1)} className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white">Continue</button>
          ) : (
            <button
              disabled={score < THRESHOLD || pending}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const res = await saveOnboarding({ name: s.name, headline: s.headline, country: s.country, skills: s.skills, sectors: s.sectors, facets: s.facets, archetype: s.archetype, terms: seeking ? toTerms(s) : null });
                  if (res.error) setError(res.error);
                  else router.push(dest);
                })
              }
              className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:bg-accent/40"
            >
              {pending ? "Saving…" : finishLabel}
            </button>
          )}
        </div>
      </div>

      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-lg border border-line p-4">
          <p className="text-sm font-medium">Matching accuracy</p>
          <div className="mt-2 h-2 rounded-full bg-surface" role="progressbar" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-2 rounded-full bg-accent transition-all" style={{ inlineSize: `${score}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted">{score}% — {score >= THRESHOLD ? "enough to apply and post" : `${THRESHOLD}% needed to apply or post`}</p>
          {missing.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs">
              {missing.map(([, w, why]) => <li key={why}><span className="font-medium">+{Math.round((w / total) * 100)}%</span> <span className="text-muted">{why}</span></li>)}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}

function Tag({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-accent bg-accent-soft text-accent-strong" : "border-line text-muted"}`}>
      {children}
    </button>
  );
}

function toTerms(s: OnboardingState): PersonTerms | null {
  if (!s.hours || !s.equityMin || !s.needsCash || !s.commitment) return null;
  const min = Number(s.equityMin);
  return {
    hoursPerWeek: Number(s.hours),
    equityMin: min,
    equityMax: s.equityMax ? Math.max(min, Number(s.equityMax)) : min,
    needsCash: s.needsCash === "yes",
    earliestStart: s.start || new Date().toISOString().slice(0, 10),
    commitment: s.commitment as Commitment,
    compensation: s.compensation.length ? s.compensation : ["equity-only"],
  };
}
