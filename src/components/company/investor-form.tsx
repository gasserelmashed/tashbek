"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { useLang } from "@/lib/use-lang";
import {
  CURRENCIES, INSTRUMENTS, INVESTOR_SECTIONS, LIST_LIMITS, PAST_ROUNDS, investorErrors, investorProgress, investorSchema,
  parseNumber, sectionProgress, type FieldDef, type InvestorErrors, type ListKey, type SectionDef,
} from "@/lib/investor";
import { saveInvestorProfile } from "@/lib/actions/investor";
import { track } from "@/lib/analytics";
import type { CountryOption } from "@/lib/i18n";
import { Button } from "../ui/button";
import { ChoiceGroup, Field, Input, Select, Textarea } from "../ui/form";
import { Alert, Card } from "../ui/card";

type Values = Record<string, unknown>;
type Row = Record<string, string>;

const LIST_COLUMNS: Record<ListKey, { key: string; kind: "text" | "number" | "int" | "month" | "url" | "round" | "instrument" | "bool" }[]> = {
  founders: [
    { key: "name", kind: "text" }, { key: "role", kind: "text" }, { key: "linkedin_url", kind: "url" },
    { key: "equity_pct", kind: "number" }, { key: "full_time", kind: "bool" },
  ],
  monthly_metrics: [
    { key: "month", kind: "month" }, { key: "revenue", kind: "number" }, { key: "customers", kind: "int" },
    { key: "active_users", kind: "int" }, { key: "burn", kind: "number" },
  ],
  funding_rounds: [
    { key: "round", kind: "round" }, { key: "month", kind: "month" }, { key: "amount", kind: "number" }, { key: "instrument", kind: "instrument" },
    { key: "post_money_valuation", kind: "number" }, { key: "lead_investor", kind: "text" }, { key: "investors", kind: "text" },
  ],
};

export function InvestorForm({ initial, countries }: { initial: Values; countries: CountryOption[] }) {
  const t = useTranslations();
  const locale = useLang();
  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<InvestorErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({ [INVESTOR_SECTIONS[0].key]: true });
  const [pending, start] = useTransition();

  const currency = String(values.currency ?? "EGP");
  const str = (k: string) => (values[k] == null ? "" : String(values[k]));
  const num = (k: string) => { const n = parseNumber(values[k]); return n === null || Number.isNaN(n) ? null : n; };
  const err = (k: string) => (errors[k] ? t(errors[k] as never) : null);
  const optional = t("common.optional");
  const fmt = (n: number, digits = 0) => new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { maximumFractionDigits: digits }).format(n);

  const set = (k: string) => (v: unknown) => {
    setValues((s) => ({ ...s, [k]: v }));
    setSaved(false);
    if (errors[k]) setErrors((e) => ({ ...e, [k]: "" }));
  };

  const rows = (k: ListKey) => (Array.isArray(values[k]) ? (values[k] as Row[]) : []);
  const setRow = (k: ListKey, i: number, col: string, v: string) => {
    setValues((s) => ({ ...s, [k]: rows(k).map((r, j) => (j === i ? { ...r, [col]: v } : r)) }));
    setSaved(false);
    const ek = `${k}.${i}.${col}`;
    if (errors[ek]) setErrors((e) => ({ ...e, [ek]: "" }));
  };
  const addRow = (k: ListKey) => set(k)([...rows(k), {}]);
  const removeRow = (k: ListKey, i: number) => {
    set(k)(rows(k).filter((_, j) => j !== i));
    // Row errors are keyed by position; clear them so they don't land on the wrong row.
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith(`${k}.`))));
  };

  const sectionOf = (key: string) => INVESTOR_SECTIONS.find((s) => s.fields.some((f) => f.key === key) || s.list === key.split(".")[0]);

  function submit() {
    const r = investorSchema.safeParse(values);
    if (!r.success) {
      const errs = investorErrors(r.error);
      setErrors(errs);
      setOpen((o) => ({ ...o, ...Object.fromEntries(Object.keys(errs).map((k) => [sectionOf(k)?.key ?? "", true])) }));
      requestAnimationFrame(() => document.getElementById("investor-errors")?.scrollIntoView({ block: "nearest" }));
      return;
    }
    start(async () => {
      const res = await saveInvestorProfile({ locale, values });
      if (res?.errors) {
        setErrors(res.errors);
        setOpen((o) => ({ ...o, ...Object.fromEntries(Object.keys(res.errors!).map((k) => [sectionOf(k)?.key ?? "", true])) }));
      } else if (res?.message) {
        setMessage(res.message);
      } else if (res?.ok) {
        setSaved(true);
        setMessage(null);
        setErrors({});
        track("company_updated");
      }
    });
  }

  const progress = investorProgress(values);
  const errorList = Object.entries(errors).filter(([, v]) => v);

  const label = (f: FieldDef) => {
    const base = t(`investor.fields.${f.key}` as never);
    if (f.kind === "money" || f.kind === "money_signed") return `${base} (${currency})`;
    if (f.kind === "usd") return `${base} (USD)`;
    if (f.kind === "percent") return `${base} (%)`;
    return base;
  };
  const hint = (key: string) => (t.has(`investor.hints.${key}` as never) ? t(`investor.hints.${key}` as never) : undefined);

  function control(f: FieldDef) {
    if (f.kind === "multi") {
      return (
        <div key={f.key} className="sm:col-span-2 lg:col-span-3"><ChoiceGroup name={f.key} legend={t(`investor.fields.${f.key}` as never)} hint={hint(f.key)} error={err(f.key)} optionalLabel={optional} max={f.maxValue}
          options={(f.options ?? []).map((o) => ({ value: o, label: t(`investor.options.${f.optionGroup}.${o}` as never) }))}
          value={Array.isArray(values[f.key]) ? (values[f.key] as string[]) : []} onChange={set(f.key)} /></div>
      );
    }
    const wide = f.kind === "textarea";
    return (
      <Field key={f.key} id={f.key} label={label(f)} hint={hint(f.key)} error={err(f.key)} optionalLabel={optional} className={wide ? "sm:col-span-2 lg:col-span-3" : undefined}>
        {(a) => {
          switch (f.kind) {
            case "textarea":
              return <Textarea {...a} value={str(f.key)} onChange={(e) => set(f.key)(e.target.value)} maxLength={f.max} rows={3} />;
            case "text":
              return <Input {...a} value={str(f.key)} onChange={(e) => set(f.key)(e.target.value)} maxLength={f.max} />;
            case "url":
              return <Input {...a} value={str(f.key)} onChange={(e) => set(f.key)(e.target.value)} type="url" inputMode="url" dir="ltr" placeholder="https://" />;
            case "date":
              return <Input {...a} value={str(f.key)} onChange={(e) => set(f.key)(e.target.value)} type="date" dir="ltr" />;
            case "select":
              return (
                <Select {...a} value={str(f.key)} onChange={(e) => set(f.key)(e.target.value)}>
                  <option value="">{t("common.choose")}</option>
                  {(f.options ?? []).map((o) => <option key={o} value={o}>{t(`investor.options.${f.optionGroup}.${o}` as never)}</option>)}
                </Select>
              );
            case "country":
              return (
                <Select {...a} value={str(f.key)} onChange={(e) => set(f.key)(e.target.value)}>
                  <option value="">{t("common.choose")}</option>
                  {countries.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </Select>
              );
            case "bool":
              return (
                <Select {...a} value={str(f.key)} onChange={(e) => set(f.key)(e.target.value)}>
                  <option value="">{t("common.choose")}</option>
                  <option value="yes">{t("common.yes")}</option>
                  <option value="no">{t("common.no")}</option>
                </Select>
              );
            default:
              return <Input {...a} value={str(f.key)} onChange={(e) => set(f.key)(e.target.value)} inputMode={f.kind === "int" ? "numeric" : "decimal"} dir="ltr" autoComplete="off" />;
          }
        }}
      </Field>
    );
  }

  /** Small computed notes that help a founder check their own numbers. */
  function derived(section: SectionDef) {
    const notes: React.ReactNode[] = [];
    if (section.key === "traction") {
      const mrr = num("mrr");
      if (mrr !== null && !str("arr")) notes.push(
        <span key="arr">{t("investor.derived.arr_from_mrr", { value: fmt(mrr * 12) })} <button type="button" className="font-semibold text-primary underline" onClick={() => set("arr")(String(mrr * 12))}>{t("investor.derived.use_it")}</button></span>,
      );
    }
    if (section.key === "unit_economics") {
      const cac = num("cac"), ltv = num("ltv");
      if (cac && ltv !== null) notes.push(<span key="ratio">{t("investor.derived.ltv_cac", { ratio: fmt(ltv / cac, 1) })}</span>);
    }
    if (section.key === "finances") {
      const cash = num("cash_in_bank"), burn = num("monthly_burn");
      if (cash !== null && burn) notes.push(
        <span key="runway">{t("investor.derived.runway", { months: fmt(cash / burn, 1) })} {!str("runway_months") ? <button type="button" className="font-semibold text-primary underline" onClick={() => set("runway_months")(String(Math.round((cash / burn) * 10) / 10))}>{t("investor.derived.use_it")}</button> : null}</span>,
      );
    }
    if (section.key === "raise") {
      const total = ["uof_product_pct", "uof_marketing_pct", "uof_team_pct", "uof_operations_pct", "uof_other_pct"].reduce((s, k) => s + (num(k) ?? 0), 0);
      if (total) notes.push(<span key="uof" className={total > 100 ? "text-danger" : undefined}>{t("investor.derived.uof_total", { total: fmt(total, 1) })}</span>);
      const amount = num("raise_amount"), committed = num("committed_amount");
      if (amount && committed !== null) notes.push(<span key="committed">{t("investor.derived.committed_share", { pct: fmt((100 * committed) / amount, 0) })}</span>);
    }
    if (section.key === "funding_history") {
      const total = ["founders_ownership_pct", "investors_ownership_pct", "esop_pct"].reduce((s, k) => s + (num(k) ?? 0), 0);
      if (total) notes.push(<span key="own" className={total > 100 ? "text-danger" : undefined}>{t("investor.derived.ownership_total", { total: fmt(total, 1) })}</span>);
    }
    return notes.length ? <div className="space-y-1 rounded-lg bg-bg px-3 py-2 text-sm text-muted sm:col-span-2 lg:col-span-3">{notes.map((n, i) => <p key={i}>{n}</p>)}</div> : null;
  }

  function listEditor(k: ListKey) {
    const list = rows(k);
    const cols = LIST_COLUMNS[k];
    return (
      <div className="space-y-3 sm:col-span-2 lg:col-span-3" id={`field-${k}`}>
        <div>
          <p className="text-sm font-semibold">{t(`investor.lists.${k}.title` as never)} <span className="text-xs font-normal text-muted">({optional})</span></p>
          <p className="text-sm text-muted">{t(`investor.lists.${k}.hint` as never)}</p>
        </div>
        {list.map((row, i) => (
          <fieldset key={i} className="rounded-lg border border-line p-3">
            <legend className="px-1 text-xs font-semibold text-muted">{(t as unknown as (key: string, values: Record<string, number>) => string)(`investor.lists.${k}.row`, { n: i + 1 })}</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {cols.map((c) => {
                const id = `${k}-${i}-${c.key}`;
                const e = errors[`${k}.${i}.${c.key}`];
                const v = row[c.key] ?? "";
                const onChange = (val: string) => setRow(k, i, c.key, val);
                let colLabel = t(`investor.lists.${k}.cols.${c.key}` as never);
                if (c.kind === "number" && k !== "founders") colLabel += ` (${currency})`;
                if (k === "founders" && c.key === "equity_pct") colLabel += " (%)";
                return (
                  <Field key={c.key} id={id} label={colLabel} error={e ? t(e as never) : null}>
                    {(a) => {
                      if (c.kind === "round" || c.kind === "instrument") {
                        const opts = c.kind === "round" ? PAST_ROUNDS : INSTRUMENTS;
                        const group = c.kind === "round" ? "past_round" : "instrument";
                        return (
                          <Select {...a} value={v} onChange={(ev) => onChange(ev.target.value)}>
                            <option value="">{t("common.choose")}</option>
                            {opts.map((o) => <option key={o} value={o}>{t(`investor.options.${group}.${o}` as never)}</option>)}
                          </Select>
                        );
                      }
                      if (c.kind === "bool") {
                        return (
                          <Select {...a} value={v} onChange={(ev) => onChange(ev.target.value)}>
                            <option value="">{t("common.choose")}</option>
                            <option value="yes">{t("common.yes")}</option>
                            <option value="no">{t("common.no")}</option>
                          </Select>
                        );
                      }
                      if (c.kind === "month") return <Input {...a} type="month" value={v} onChange={(ev) => onChange(ev.target.value)} dir="ltr" placeholder="2026-01" />;
                      if (c.kind === "url") return <Input {...a} type="url" inputMode="url" value={v} onChange={(ev) => onChange(ev.target.value)} dir="ltr" placeholder="https://linkedin.com/in/…" />;
                      if (c.kind === "number" || c.kind === "int") return <Input {...a} value={v} onChange={(ev) => onChange(ev.target.value)} inputMode={c.kind === "int" ? "numeric" : "decimal"} dir="ltr" autoComplete="off" />;
                      return <Input {...a} value={v} onChange={(ev) => onChange(ev.target.value)} maxLength={c.key === "investors" ? 300 : 120} />;
                    }}
                  </Field>
                );
              })}
            </div>
            <div className="mt-2 flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => removeRow(k, i)}>
                <Trash2 className="size-4" aria-hidden="true" /> {t("investor.remove_row")}
              </Button>
            </div>
          </fieldset>
        ))}
        {list.length < LIST_LIMITS[k] ? (
          <Button variant="secondary" size="sm" onClick={() => addRow(k)}>
            <Plus className="size-4" aria-hidden="true" /> {t(`investor.lists.${k}.add` as never)}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-4 pb-24">
      <Card className="space-y-4">
        <Alert tone="info" title={t("investor.private_title")}>{t("investor.private_body")}</Alert>
        <div>
          <div className="flex items-center justify-between text-sm"><span>{t("investor.progress")}</span><span className="font-bold">{t("investor.progress_count", { filled: progress.filled, total: progress.total })}</span></div>
          <div className="mt-1 h-2 rounded-full bg-bg" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100} aria-label={t("investor.progress")}>
            <div className="h-2 rounded-full bg-primary" style={{ width: `${progress.percent}%` }} />
          </div>
        </div>
        <Field id="currency" label={t("investor.fields.currency")} hint={t("investor.hints.currency")} className="max-w-xs">
          {(a) => (
            <Select {...a} value={currency} onChange={(e) => set("currency")(e.target.value)}>
              {CURRENCIES.map((c) => <option key={c} value={c}>{t(`investor.options.currency.${c}` as never)}</option>)}
            </Select>
          )}
        </Field>
      </Card>

      <div id="investor-errors">
        {errorList.length ? (
          <Alert tone="danger" title={t("company.error_summary", { count: errorList.length })}>
            <ul className="list-disc ps-5">
              {errorList.map(([k, v]) => {
                const [base, i, col] = k.split(".");
                const name = col ? `${t(`investor.lists.${base}.title` as never)} ${Number(i) + 1}: ${t(`investor.lists.${base}.cols.${col}` as never)}` : t(`investor.fields.${base}` as never);
                return <li key={k}><a href={`#field-${col ? `${base}-${i}-${col}` : base}`} className="underline">{name}</a>: {t(v as never)}</li>;
              })}
            </ul>
          </Alert>
        ) : null}
        {message ? <Alert tone="danger">{t(message as never)}</Alert> : null}
      </div>

      {INVESTOR_SECTIONS.map((s) => {
        const p = sectionProgress(s, values);
        return (
          <details key={s.key} open={open[s.key] ?? false} onToggle={(e) => { const isOpen = (e.currentTarget as HTMLDetailsElement).open; setOpen((o) => (o[s.key] === isOpen ? o : { ...o, [s.key]: isOpen })); }}
            className="group rounded-[var(--radius-card)] border border-line bg-surface">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5">
              <span>
                <span className="block text-lg font-bold">{t(`investor.sections.${s.key}.title` as never)}</span>
                <span className="block text-sm text-muted">{t(`investor.sections.${s.key}.description` as never)}</span>
              </span>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${p.filled ? "bg-primary-soft text-primary-strong" : "bg-bg text-muted"}`}>
                {t("investor.section_count", { filled: p.filled, total: p.total })}
              </span>
            </summary>
            <div className="grid gap-5 border-t border-line p-5 sm:grid-cols-2 lg:grid-cols-3">
              {s.list === "founders" ? listEditor("founders") : null}
              {s.fields.map((f) => control(f))}
              {derived(s)}
              {s.list && s.list !== "founders" ? listEditor(s.list) : null}
            </div>
          </details>
        );
      })}

      <div className="sticky bottom-[calc(3.25rem+env(safe-area-inset-bottom))] z-10 -mx-4 lg:bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
        <p className="text-sm text-muted" role="status">{saved ? <span className="font-semibold text-success">{t("company.saved")}</span> : t("investor.save_note")}</p>
        <Button type="submit" disabled={pending}>{pending ? t("common.saving") : t("common.save_changes")}</Button>
      </div>
    </form>
  );
}
