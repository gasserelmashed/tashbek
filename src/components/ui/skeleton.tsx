import { cn } from "@/lib/cn";

/** A grey placeholder block that pulses while content streams in (still under reduced motion). */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-line/70 motion-reduce:animate-none", className)} aria-hidden="true" />;
}

/** The page shell while a page loads: a title line and three list rows, shaped like the real thing. */
export function PageSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-4 px-4" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-6 w-40" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="-mx-4 space-y-3 border-y border-line bg-surface p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/3" /><Skeleton className="h-3 w-1/4" /></div>
          </div>
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-4/5" />
        </div>
      ))}
    </div>
  );
}
