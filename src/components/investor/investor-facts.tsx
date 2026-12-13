import { ExternalLink } from "lucide-react";
import type { InvestorAccount } from "@/lib/investor-account";
import { countryName, formatNumber, type Locale } from "@/lib/i18n";
import type { Sector } from "@/lib/types";
import { formatMoney } from "../company/investor-panel";

type T = (key: string, values?: Record<string, string | number>) => string;

type Facts = Pick<InvestorAccount,
  "display_name" | "kind" | "firm_name" | "title" | "website" | "linkedin_url" | "country" | "city" | "bio" | "contact_email"
  | "ticket_currency" | "ticket_min" | "ticket_max" | "rounds" | "sectors" | "geographies" | "instruments" | "investments_count" | "portfolio" | "thesis"
> & { phone?: string | null };

/** Ticket size as one line: "50,000 to 250,000 USD", "from 50,000 USD", "up to 250,000 USD". */
export function ticketLine(locale: Locale, t: T, inv: Pick<Facts, "ticket_currency" | "ticket_min" | "ticket_max">) {
  const min = inv.ticket_min !== null ? formatMoney(locale, Number(inv.ticket_min), inv.ticket_currency) : null;
  const max = inv.ticket_max !== null ? formatMoney(locale, Number(inv.ticket_max), inv.ticket_currency) : null;
  if (min && max) return t("investorAccount.ticket.range", { min, max });
  if (min) return t("investorAccount.ticket.from", { min });
  if (max) return t("investorAccount.ticket.up_to", { max });
  return null;
}

/** An investor's profile as a short, readable block (for the company asked and for the platform team). */
export function InvestorFacts({ inv, locale, t, sectors }: { inv: Facts; locale: Locale; t: T; sectors: Sector[] }) {
  const sectorLabel = (s: string) => {
    const x = sectors.find((o) => o.slug === s);
    return x ? (locale === "ar" ? x.name_ar : x.name_en) : s;
  };
  const ticket = ticketLine(locale, t, inv);
  const rows: [string, string][] = [
    ticket ? [t("investorAccount.fields.ticket"), ticket] : null,
    inv.rounds.length ? [t("investorAccount.fields.rounds"), inv.rounds.map((r) => t(`investorAccount.rounds.${r}`)).join("، ")] : null,
    inv.sectors.length ? [t("investorAccount.fields.sectors"), inv.sectors.map(sectorLabel).join("، ")] : null,
    inv.geographies.length ? [t("investorAccount.fields.geographies"), inv.geographies.map((g) => countryName(locale, g)).join("، ")] : null,
    inv.instruments.length ? [t("investorAccount.fields.instruments"), inv.instruments.map((r) => t(`investorAccount.instruments.${r}`)).join("، ")] : null,
    inv.investments_count !== null ? [t("investorAccount.fields.investments_count"), formatNumber(locale, Number(inv.investments_count))] : null,
  ].filter(Boolean) as [string, string][];
  return (
    <div className="space-y-3 text-sm">
      <div>
        <p className="text-base font-bold">{inv.display_name}</p>
        <p className="text-muted">
          {[t(`investorAccount.kinds.${inv.kind}`), [inv.title, inv.firm_name].filter(Boolean).join(", "), [inv.city, countryName(locale, inv.country)].filter(Boolean).join("، ")].filter(Boolean).join(" · ")}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
          <a href={`mailto:${inv.contact_email}`} className="text-primary underline" dir="ltr">{inv.contact_email}</a>
          {inv.phone ? <span dir="ltr">{inv.phone}</span> : null}
          {inv.website ? <a href={inv.website} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-primary underline" dir="ltr">{inv.website.replace(/^https?:\/\//, "")}<ExternalLink className="size-3" aria-hidden="true" /></a> : null}
          {inv.linkedin_url ? <a href={inv.linkedin_url} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline" dir="ltr">LinkedIn</a> : null}
        </p>
      </div>
      {rows.length ? (
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {rows.map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
        </dl>
      ) : null}
      {[["bio", inv.bio], ["thesis", inv.thesis], ["portfolio", inv.portfolio]].map(([k, v]) => v ? (
        <div key={k}>
          <p className="font-semibold">{t(`investorAccount.fields.${k as "bio"}`)}</p>
          <p className="mt-0.5 whitespace-pre-line">{v}</p>
        </div>
      ) : null)}
    </div>
  );
}
