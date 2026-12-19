import { Award, BriefcaseBusiness, CalendarDays, CircleHelp, Coins, Lightbulb, PartyPopper, PenLine, Rocket, Target, type LucideIcon } from "lucide-react";
import type { PostKind } from "@/lib/social";

/** One line icon per post kind, from the same set as the rest of the app. */
export const KIND_ICON: Record<PostKind, LucideIcon> = {
  update: PenLine, launch: Rocket, milestone: Award, hiring: BriefcaseBusiness, fundraising: Coins,
  win: PartyPopper, ask: CircleHelp, event: CalendarDays, insight: Lightbulb, opportunity: Target,
};

export function KindIcon({ kind, className = "size-3.5" }: { kind: PostKind; className?: string }) {
  const Icon = KIND_ICON[kind];
  return <Icon className={className} strokeWidth={2} aria-hidden="true" />;
}
