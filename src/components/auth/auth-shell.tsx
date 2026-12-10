import { ShieldCheck } from "lucide-react";
import { Card } from "../ui/card";
import { BrandWeave, Logo, LogoMark } from "../brand/logo";

/**
 * Sign-in, sign-up and password pages: a night brand panel (desktop) beside the form card.
 * Everything the panel says that a founder needs (e.g. "already have an account?") is also in
 * `footer`, because the panel is hidden on phones.
 */
export function AuthShell({ title, description, children, panel, footer, brandName, secureNote }: {
  title: string;
  description?: string;
  children: React.ReactNode;
  panel?: React.ReactNode;
  footer?: React.ReactNode;
  brandName: string;
  secureNote: string;
}) {
  return (
    <div className="mx-auto grid max-w-6xl items-stretch gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:gap-10">
      <aside className="relative isolate hidden min-h-[36rem] flex-col justify-between overflow-hidden rounded-[2rem] bg-night p-10 text-white lg:flex">
        <BrandWeave className="absolute inset-x-0 bottom-0 -z-10 h-2/5 w-full text-white opacity-40" />
        <Logo name={brandName} tone="inverse" />
        <div className="space-y-6">{panel}</div>
        <p className="flex items-center gap-2 text-sm text-white/75"><ShieldCheck className="size-5 shrink-0 text-spark" aria-hidden="true" />{secureNote}</p>
      </aside>
      <div className="flex items-center justify-center">
        <Card className="w-full max-w-md p-6 shadow-[0_1px_2px_rgba(22,19,45,0.04),0_12px_32px_-12px_rgba(22,19,45,0.12)] sm:p-8">
          <LogoMark className="mb-5 size-10" />
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          {description ? <p className="mt-2 text-muted">{description}</p> : null}
          <div className="mt-6">{children}</div>
          {footer ? <div className="mt-6 border-t border-line pt-5 text-center text-sm">{footer}</div> : null}
        </Card>
      </div>
    </div>
  );
}

/** A panel headline with a check-list, in the panel's light-on-night style. */
export function PanelPoints({ eyebrow, title, points }: { eyebrow?: string; title: string; points: string[] }) {
  return (
    <>
      <div className="space-y-2">
        {eyebrow ? <p className="text-sm font-semibold text-spark">{eyebrow}</p> : null}
        <h2 className="text-3xl font-bold leading-tight">{title}</h2>
      </div>
      <ul className="space-y-4">
        {points.map((p) => (
          <li key={p} className="flex gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-spark text-ink" aria-hidden="true">
              <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m3.5 8.5 3 3 6-7" /></svg>
            </span>
            <span className="text-white/85">{p}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
