import { BadgeCheck, Building2, TrendingUp, Rocket, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";
import { avatarTone, initials, type Actor } from "@/lib/social";

/** A picture for whoever spoke: the startup's logo, or initials in a stable colour. */
export function Avatar({ actor, name, size = 40, className }: { actor: Actor | null | undefined; name: string; size?: number; className?: string }) {
  const style = { width: size, height: size };
  if (actor?.avatar) {
    // eslint-disable-next-line @next/next/no-img-element -- logos come from the storage bucket at any size
    return <img src={actor.avatar} alt="" width={size} height={size} style={style} className={cn("shrink-0 rounded-xl border border-line bg-surface object-contain", className)} />;
  }
  if (actor?.kind === "team") {
    return <span style={style} className={cn("grid shrink-0 place-items-center rounded-xl bg-primary text-white", className)} aria-hidden="true"><span className="text-[0.55em] font-bold">T</span></span>;
  }
  const round = actor?.kind === "investor" || actor?.kind === "talent" || actor?.kind === "member";
  return (
    <span style={{ ...style, fontSize: Math.max(11, Math.round(size / 2.8)) }} aria-hidden="true"
      className={cn("grid shrink-0 place-items-center font-bold", round ? "rounded-full" : "rounded-xl", avatarTone(actor?.id ?? name), className)}>
      {initials(name)}
    </span>
  );
}

/** The small mark next to a verified startup, an accelerator, an approved investor or the team. */
export function VerifiedMark({ label }: { label: string }) {
  return <BadgeCheck className="inline size-4 shrink-0 text-primary" role="img" aria-label={label} />;
}

/** A tiny icon for the kind of identity, for lists where the avatar alone is ambiguous. */
export function ActorKindIcon({ kind }: { kind: Actor["kind"] }) {
  const Icon = kind === "company" ? Rocket : kind === "organization" ? Building2 : kind === "investor" ? TrendingUp : UserRound;
  return <Icon className="size-3.5 shrink-0" aria-hidden="true" />;
}
