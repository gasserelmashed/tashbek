import { cn } from "@/lib/cn";

/**
 * The Tashbek mark: the letter ت. Its two dots are a startup (solid) and an opportunity (open ring),
 * joined by a thread (the match); the bowl is the platform that holds them. Always one colour:
 * ink on light backgrounds, white on dark ones.
 */
export function LogoMark({ className, tone = "color" }: { className?: string; tone?: "color" | "inverse" }) {
  const ink = tone === "inverse" ? "#ffffff" : "var(--color-ink)";
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={cn("shrink-0", className)}>
      <path d="M7 21c0 10 7.6 17 17 17s17-7 17-17" fill="none" stroke={ink} strokeWidth="6" strokeLinecap="round" />
      <path d="M16 11h11" stroke={ink} strokeWidth="3" strokeLinecap="round" />
      <circle cx="16" cy="11" r="5" fill={ink} />
      <circle cx="32" cy="11" r="3.75" fill="none" stroke={ink} strokeWidth="2.5" />
    </svg>
  );
}

/** Mark + wordmark. The name is real text (Readex Pro), so it stays sharp and translatable. */
export function Logo({ name, className, tone = "color" }: { name: string; className?: string; tone?: "color" | "inverse" }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-xl font-bold", tone === "inverse" ? "text-white" : "text-ink", className)}>
      <LogoMark tone={tone} className="size-8" />
      {name}
    </span>
  );
}

/** The weave: a dot grid where a few dots are joined. Decorative background for brand moments. */
export function BrandWeave({ className }: { className?: string }) {
  const dots: [number, number][] = [];
  for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++) dots.push([20 + x * 40, 20 + y * 40]);
  return (
    <svg viewBox="0 0 360 280" aria-hidden="true" focusable="false" className={className} preserveAspectRatio="xMidYMid slice">
      <g fill="currentColor" opacity="0.18">{dots.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" />)}</g>
      <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M60 60 140 100 220 60 300 140" opacity="0.9" />
        <path d="M100 220 180 180 260 220" opacity="0.6" strokeDasharray="2 8" />
      </g>
      <g stroke="currentColor" strokeWidth="2.5">
        <circle cx="60" cy="60" r="7" fill="currentColor" />
        <circle cx="300" cy="140" r="8" fill="none" />
        <circle cx="100" cy="220" r="7" fill="currentColor" />
        <circle cx="260" cy="220" r="8" fill="none" />
      </g>
    </svg>
  );
}
