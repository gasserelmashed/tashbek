import Link from "next/link";
import { respondToConnection } from "@/lib/actions/talent";
import { shareText, type ConnectionStatus, type EquityRole, type TalentCard } from "@/lib/talent";
import { countryName, type Locale } from "@/lib/i18n";
import type { Sector } from "@/lib/types";
import { Badge, Card } from "../ui/card";
import { Button } from "../ui/button";

export type T = (key: string, values?: Record<string, string | number>) => string;

export type RoleWithCompany = EquityRole & { company: { name: string; slug: string; one_liner: string; sectors: string[]; logo_url: string | null } | null };

/** "Equity 5–15%" or "Revenue share 10%". */
export function shareLabel(t: T, role: Pick<EquityRole, "compensation_type" | "equity_min" | "equity_max" | "revenue_share_pct">) {
  const share = shareText(role);
  const kind = t(`talent.compensation.${role.compensation_type}`);
  return share ? `${kind} · ${share}` : kind;
}

export function fitBadge(t: T, score: number) {
  if (score >= 70) return <Badge tone="success">{t("talent.fit.strong")}</Badge>;
  if (score >= 45) return <Badge tone="primary">{t("talent.fit.good")}</Badge>;
  return null;
}

/** One role in a list: what it is, who offers it and the share. */
export function RoleListItem({ locale, t, role, fit }: { locale: Locale; t: T; role: RoleWithCompany; fit?: number }) {
  return (
    <Card className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold">
            <Link href={`/${locale}/roles/${role.id}`} className="hover:text-primary hover:underline">{role.title}</Link>
          </h3>
          {role.company ? <p className="text-sm text-muted">{role.company.name} · {role.company.one_liner}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {fit !== undefined ? fitBadge(t, fit) : null}
          <Badge tone="accent">{shareLabel(t, role)}</Badge>
        </div>
      </div>
      <p className="line-clamp-2 text-sm">{role.description}</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        <span>{t(`talent.categories.${role.category}`)}</span>
        <span>{t(`talent.work_modes.${role.work_mode}`)}{role.city ? ` · ${role.city}` : ""}</span>
        {role.hours_per_week ? <span>{t("talent.hours_week", { n: role.hours_per_week })}</span> : null}
      </p>
    </Card>
  );
}

/** The facts of a person's profile, shared by the directory, the person's page and the company's list. */
export function TalentFacts({ locale, t, person, sectors }: {
  locale: Locale; t: T; sectors: Sector[];
  person: Pick<TalentCard, "primary_role" | "headline" | "skills" | "experience_years" | "availability_hours" | "compensation_types" | "expectations" | "sectors" | "work_modes" | "country" | "city">;
}) {
  const sectorNames = person.sectors.map((s) => {
    const x = sectors.find((y) => y.slug === s);
    return x ? (locale === "ar" ? x.name_ar : x.name_en) : s;
  });
  return (
    <div className="space-y-2 text-sm">
      {person.headline ? <p>{person.headline}</p> : null}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
        <span>{t(`talent.categories.${person.primary_role}`)}</span>
        {person.experience_years !== null ? <span>{t("talent.years", { n: person.experience_years })}</span> : null}
        {person.availability_hours ? <span>{t("talent.hours_week", { n: person.availability_hours })}</span> : null}
        <span>{[person.city, countryName(locale, person.country)].filter(Boolean).join("، ")}</span>
        {person.work_modes.length ? <span>{person.work_modes.map((m) => t(`talent.work_modes.${m}`)).join("، ")}</span> : null}
      </p>
      {person.compensation_types.length ? (
        <div className="flex flex-wrap gap-2">
          {person.compensation_types.map((c) => <Badge key={c} tone="accent">{t(`talent.compensation.${c}`)}</Badge>)}
        </div>
      ) : null}
      {person.skills.length ? (
        <div className="flex flex-wrap gap-1.5">
          {person.skills.map((s) => <Badge key={s}>{s}</Badge>)}
        </div>
      ) : null}
      {sectorNames.length ? <p className="text-muted">{t("talent.sectors_label")}: {sectorNames.join("، ")}</p> : null}
      {person.expectations ? <p className="whitespace-pre-line"><span className="font-semibold">{t("talent.fields.expectations")}: </span>{person.expectations}</p> : null}
    </div>
  );
}

const STATUS_TONE: Record<ConnectionStatus, "warning" | "success" | "neutral"> = {
  pending: "warning", accepted: "success", declined: "neutral", withdrawn: "neutral",
};

export function ConnectionBadge({ t, status }: { t: T; status: ConnectionStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{t(`talent.status.${status}`)}</Badge>;
}

/** The buttons for one connection: the receiver accepts or declines, the side that started it can withdraw. */
export function ConnectionActions({ locale, t, id, side, mine, status }: {
  locale: Locale; t: T; id: string; side: "talent" | "company"; mine: boolean; status: ConnectionStatus;
}) {
  if (status !== "pending") return null;
  const button = (next: "accepted" | "declined" | "withdrawn", label: string, variant: "primary" | "secondary" | "ghost") => (
    <form action={respondToConnection}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="connection_id" value={id} />
      <input type="hidden" name="status" value={next} />
      <input type="hidden" name="side" value={side} />
      <Button type="submit" size="sm" variant={variant}>{label}</Button>
    </form>
  );
  return (
    <div className="flex flex-wrap gap-2">
      {mine ? button("withdrawn", t("talent.actions.withdraw"), "ghost") : (
        <>
          {button("accepted", t("talent.actions.accept"), "primary")}
          {button("declined", t("talent.actions.decline"), "secondary")}
        </>
      )}
    </div>
  );
}

/** Contact details, shown once the other side may see them. */
export function ContactLine({ t, email, phone }: { t: T; email: string | null; phone: string | null }) {
  if (!email && !phone) return null;
  return (
    <p className="text-sm">
      <span className="font-semibold">{t("talent.contact")}: </span>
      {email ? <a href={`mailto:${email}`} className="text-primary underline-offset-4 hover:underline" dir="ltr">{email}</a> : null}
      {email && phone ? " · " : null}
      {phone ? <a href={`tel:${phone.replace(/[^+0-9]/g, "")}`} className="text-primary underline-offset-4 hover:underline" dir="ltr">{phone}</a> : null}
    </p>
  );
}

/** External links a person added (LinkedIn, portfolio, GitHub). */
export function ProfileLinks({ t, person }: { t: T; person: Pick<TalentCard, "linkedin_url" | "portfolio_url" | "github_url"> }) {
  const links = ([["linkedin_url", "LinkedIn"], ["portfolio_url", t("talent.fields.portfolio_url")], ["github_url", "GitHub"]] as const)
    .filter(([k]) => person[k]);
  if (!links.length) return null;
  return (
    <p className="flex flex-wrap gap-4 text-sm">
      {links.map(([k, label]) => (
        <a key={k} href={person[k]!} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-primary underline-offset-4 hover:underline">{label}</a>
      ))}
    </p>
  );
}
