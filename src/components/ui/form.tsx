import { cn } from "@/lib/cn";

// Form primitives. Every control gets a visible label, and hints and errors are tied to the
// control with aria-describedby so screen readers announce them (WCAG 1.3.1, 3.3.1, 3.3.2).

const control =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-base text-ink transition-colors placeholder:text-muted/80 hover:border-muted/60 focus:border-ink aria-[invalid=true]:border-danger";

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, "min-h-11", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, "min-h-24", className)} {...props} />;
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(control, "min-h-11 appearance-auto", className)} {...props}>
      {children}
    </select>
  );
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("block text-sm font-semibold text-ink", className)} {...props} />;
}

export function describedBy(id: string, hint?: React.ReactNode, error?: string | null) {
  return [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
}

/** Label + control + hint + error. The child receives the ids it needs. */
export function Field({
  id, label, hint, error, required, optionalLabel, children, className,
}: {
  id: string;
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  required?: boolean;
  optionalLabel?: string;
  className?: string;
  children: (a11y: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean; required?: boolean }) => React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)} id={`field-${id}`}>
      <Label htmlFor={id}>
        {label}
        {!required && optionalLabel ? <span className="ms-1 text-xs font-normal text-muted">({optionalLabel})</span> : null}
      </Label>
      {hint ? <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p> : null}
      {children({ id, "aria-describedby": describedBy(id, hint, error), "aria-invalid": error ? true : undefined, required })}
      {error ? <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p> : null}
    </div>
  );
}

/** A group of related checkboxes or radios with a legend (fieldset), rendered as chips. */
export function ChoiceGroup({
  name, legend, hint, error, options, value, onChange, max, type = "checkbox", required, optionalLabel, columns = false,
}: {
  name: string;
  legend: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (next: string[]) => void;
  max?: number;
  type?: "checkbox" | "radio";
  required?: boolean;
  optionalLabel?: string;
  columns?: boolean;
}) {
  const atMax = max !== undefined && value.length >= max;
  return (
    <fieldset className="space-y-2" id={`field-${name}`} aria-describedby={describedBy(name, hint, error)} aria-invalid={error ? true : undefined}>
      <legend className="text-sm font-semibold text-ink">
        {legend}
        {!required && optionalLabel ? <span className="ms-1 text-xs font-normal text-muted">({optionalLabel})</span> : null}
      </legend>
      {hint ? <p id={`${name}-hint`} className="text-sm text-muted">{hint}</p> : null}
      <div className={cn("flex flex-wrap gap-2", columns && "grid grid-cols-1 sm:grid-cols-2")}>
        {options.map((o, i) => {
          const checked = value.includes(o.value);
          const disabled = type === "checkbox" && atMax && !checked;
          return (
            <label
              key={o.value}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
                checked ? "border-primary bg-primary-soft text-primary-strong" : "border-line bg-surface text-ink",
                disabled && "cursor-not-allowed opacity-50",
              )}
            >
              <input
                type={type}
                name={name}
                id={i === 0 ? name : undefined}
                value={o.value}
                checked={checked}
                disabled={disabled}
                onChange={(e) => {
                  if (type === "radio") onChange([o.value]);
                  else onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value));
                }}
                className="size-4 accent-[var(--color-primary)]"
              />
              {o.label}
            </label>
          );
        })}
      </div>
      {error ? <p id={`${name}-error`} className="text-sm font-medium text-danger">{error}</p> : null}
    </fieldset>
  );
}

export function Checkbox({ id, label, hint, checked, onChange, name, defaultChecked }: {
  id: string; label: React.ReactNode; hint?: React.ReactNode; checked?: boolean; defaultChecked?: boolean; name?: string;
  onChange?: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={id} name={name ?? id} type="checkbox" checked={checked} defaultChecked={defaultChecked}
        onChange={onChange ? (e) => onChange(e.target.checked) : undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="mt-1 size-5 shrink-0 accent-[var(--color-primary)]"
      />
      <div>
        <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
        {hint ? <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}
