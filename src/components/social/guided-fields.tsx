"use client";

import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Details, Template } from "@/lib/post-templates";

/**
 * The guided part of the composer: the points this kind of post should cover, then the choices and
 * short fields for it. Values go to the form as one JSON field ("details"); the server keeps only
 * what the template allows.
 */
export function GuidedFields({ actor, kind, template, value, onChange, missing }: {
  actor: string; kind: string; template: Template; value: Details; onChange: (next: Details) => void; missing?: string;
}) {
  const t = useTranslations("social");
  const tk = (key: string) => t(key as never);
  const points = Array.from({ length: template.points }, (_, i) => tk(`templates.${actor}.${kind}.p${i + 1}`));
  const set = (key: string, v: string | string[] | undefined) => {
    const next = { ...value };
    if (v === undefined || (Array.isArray(v) && !v.length) || v === "") delete next[key];
    else next[key] = v;
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-bg px-3 py-2.5">
        <p className="text-xs font-semibold text-muted">{t("composer.cover")}</p>
        <ul className="mt-1 space-y-0.5 text-[0.8125rem] text-ink">
          {points.map((p) => <li key={p} className="flex gap-1.5"><span aria-hidden="true" className="text-muted">·</span>{p}</li>)}
        </ul>
      </div>
      {template.fields.map((f) => {
        const label = tk(`fields.${f.key}.label`);
        const opt = (o: string) => tk(`fields.${f.key}.options.${o}`);
        const error = missing === f.key;
        if (f.type === "text") {
          return (
            <label key={f.key} className="block text-[0.8125rem] font-semibold">
              {label}{f.required ? <span className="text-muted"> *</span> : null}
              <input value={(value[f.key] as string) ?? ""} maxLength={f.max} onChange={(e) => set(f.key, e.target.value)}
                aria-invalid={error || undefined} placeholder={tk(`fields.${f.key}.placeholder`)}
                className={cn("mt-1 min-h-10 w-full rounded-lg border bg-surface px-3 text-sm font-normal", error ? "border-danger" : "border-line")} />
            </label>
          );
        }
        const selected = value[f.key];
        const picked = (o: string) => (Array.isArray(selected) ? selected.includes(o) : selected === o);
        const toggle = (o: string) => {
          if (f.type === "choice") return set(f.key, selected === o ? undefined : o);
          const list = Array.isArray(selected) ? selected : [];
          return set(f.key, list.includes(o) ? list.filter((x) => x !== o) : [...list, o].slice(-f.max));
        };
        return (
          <fieldset key={f.key} aria-invalid={error || undefined}>
            <legend className="mb-1.5 text-[0.8125rem] font-semibold">
              {label}{f.required ? <span className="text-muted"> *</span> : null}
              {f.type === "multi" ? <span className="ms-1 text-xs font-normal text-muted">{t("composer.pick_up_to", { count: f.max })}</span> : null}
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {f.options.map((o) => {
                const on = picked(o);
                return (
                  <button key={o} type="button" role={f.type === "choice" ? "radio" : "checkbox"} aria-checked={on} onClick={() => toggle(o)}
                    className={cn("inline-flex min-h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors",
                      on ? "border-ink bg-ink text-white" : error ? "border-danger text-ink" : "border-line bg-surface text-ink")}>
                    {on && f.type === "multi" ? <Check className="size-3.5" aria-hidden="true" /> : null}{opt(o)}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
