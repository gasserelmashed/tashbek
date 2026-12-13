import Link from "next/link";
import { Lock } from "lucide-react";
import { countryName, formatDate, type Locale } from "@/lib/i18n";
import {
  INVESTOR_SECTIONS, investorProgress, type FieldDef, type Founder, type FundingRound, type InvestorProfile, type MonthlyMetric,
} from "@/lib/investor";
import { Badge, Card } from "../ui/card";
import { buttonVariants } from "../ui/button";

type T = (key: string, values?: Record<string, string | number>) => string;

const nf = (locale: Locale, opts: Intl.NumberFormatOptions = {}) =>
  new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", opts);

export function formatMoney(locale: Locale, value: number, currency: string) {
  try {
    return nf(locale, { style: "currency", currency, currencyDisplay: "code", maximumFractionDigits: value % 1 ? 2 : 0 }).format(value);
  } catch {
    return `${nf(locale).format(value)} ${currency}`;
  }
}

const isSet = (v: unknown) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0);
const toNum = (v: unknown) => (typeof v === "number" ? v : Number(v));
const month = (locale: Locale, ym: string) => formatDate(locale, `${ym}-01`, { year: "numeric", month: "short" });

function display(f: FieldDef, v: unknown, row: InvestorProfile, locale: Locale, t: T): string {
  switch (f.kind) {
    case "money": case "money_signed": return formatMoney(locale, toNum(v), row.currency);
    case "usd": return formatMoney(locale, toNum(v), "USD");
    case "percent": return `${nf(locale, { maximumFractionDigits: 2 }).format(toNum(v))}%`;
    case "int": return nf(locale).format(toNum(v));
    case "number": return nf(locale, { maximumFractionDigits: 1 }).format(toNum(v));
    case "date": return formatDate(locale, String(v));
    case "bool": return v ? t("common.yes") : t("common.no");
    case "country": return countryName(locale, String(v));
    case "select": return t(`investor.options.${f.optionGroup}.${v}`);
    case "multi": return (v as string[]).map((o) => t(`investor.options.${f.optionGroup}.${o}`)).join("، ");
    default: return String(v);
  }
}

/**
 * Read-only investor data on a company page. Shown to the company's owner, the platform team and
 * verified investors the company let in; the caller decides that, and the database enforces it
 * (row-level security, private.investor_can_view).
 */
export function InvestorPanel({ row, locale, t, isOwner, badge }: { row: InvestorProfile | null; locale: Locale; t: T; isOwner: boolean; badge?: string }) {
  const editHref = `/${locale}/settings/company/investors`;
  const progress = investorProgress(row);

  if (!row || progress.filled === 0) {
    if (!isOwner) return null;
    return (
      <Card className="space-y-3">
        <h2 className="font-bold">{t("investor.panel.title")}</h2>
        <p className="text-sm text-muted">{t("investor.panel.empty")}</p>
        <Link href={editHref} className={buttonVariants({ size: "sm" })}>{t("investor.panel.add")}</Link>
      </Card>
    );
  }

  const founders = (row.founders ?? []) as Founder[];
  const metrics = (row.monthly_metrics ?? []) as MonthlyMetric[];
  const rounds = (row.funding_rounds ?? []) as FundingRound[];
  const maxRevenue = Math.max(0, ...metrics.map((m) => toNum(m.revenue ?? 0)));

  return (
    <section aria-labelledby="investor-data" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="investor-data" className="text-xl font-bold">{t("investor.panel.title")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="warning"><Lock className="size-3" aria-hidden="true" /> {badge ?? t("investor.panel.private_badge")}</Badge>
          {isOwner ? <Link href={editHref} className="text-sm font-semibold text-primary hover:underline">{t("investor.panel.edit")}</Link> : null}
        </div>
      </div>
      <p className="text-sm text-muted">
        {t("investor.panel.summary", { filled: progress.filled, total: progress.total })}
        {row.metrics_as_of ? ` · ${t("investor.panel.as_of", { date: formatDate(locale, String(row.metrics_as_of)) })}` : ""}
      </p>

      {INVESTOR_SECTIONS.map((s) => {
        const facts = s.fields.filter((f) => isSet(row[f.key]) && f.kind !== "textarea");
        const texts = s.fields.filter((f) => isSet(row[f.key]) && f.kind === "textarea");
        const hasList = (s.list === "founders" && founders.length) || (s.list === "monthly_metrics" && metrics.length) || (s.list === "funding_rounds" && rounds.length);
        if (!facts.length && !texts.length && !hasList) return null;
        return (
          <Card key={s.key} className="space-y-4">
            <h3 className="font-bold">{t(`investor.sections.${s.key}.title`)}</h3>
            {facts.length ? (
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {facts.map((f) => (
                  <div key={f.key}>
                    <dt className="text-muted">{t(`investor.fields.${f.key}`)}</dt>
                    <dd className="font-semibold" dir={f.kind === "url" ? "ltr" : undefined}>
                      {f.kind === "url"
                        ? <a href={String(row[f.key])} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-primary underline">{String(row[f.key]).replace(/^https?:\/\//, "")}</a>
                        : display(f, row[f.key], row, locale, t)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {texts.map((f) => (
              <div key={f.key} className="text-sm">
                <p className="font-semibold">{t(`investor.fields.${f.key}`)}</p>
                <p className="mt-1 whitespace-pre-line">{String(row[f.key])}</p>
              </div>
            ))}

            {s.list === "founders" && founders.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {founders.map((p, i) => (
                  <li key={i} className="rounded-lg border border-line p-3 text-sm">
                    <p className="font-semibold">{p.name}{p.role ? ` · ${p.role}` : ""}</p>
                    <p className="text-muted">
                      {[p.equity_pct !== null && p.equity_pct !== undefined ? t("investor.panel.equity", { pct: nf(locale, { maximumFractionDigits: 2 }).format(toNum(p.equity_pct)) }) : null,
                        p.full_time === true ? t("investor.panel.full_time") : p.full_time === false ? t("investor.panel.part_time") : null].filter(Boolean).join(" · ")}
                    </p>
                    {p.linkedin_url ? <a href={p.linkedin_url} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline" dir="ltr">LinkedIn</a> : null}
                  </li>
                ))}
              </ul>
            ) : null}

            {s.list === "monthly_metrics" && metrics.length ? (
              <div className="space-y-2">
                <p className="text-sm font-semibold">{t("investor.lists.monthly_metrics.title")}</p>
                {maxRevenue > 0 ? (
                  <div className="flex h-24 items-end gap-1" aria-hidden="true">
                    {metrics.map((m) => (
                      <div key={m.month} className="flex-1 rounded-t bg-primary/70" style={{ height: `${Math.max(2, (100 * toNum(m.revenue ?? 0)) / maxRevenue)}%` }} title={`${m.month}: ${m.revenue ?? 0}`} />
                    ))}
                  </div>
                ) : null}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[28rem] text-sm">
                    <thead className="text-muted">
                      <tr>{["month", "revenue", "customers", "active_users", "burn"].map((c) => <th key={c} scope="col" className="py-1 text-start font-normal">{t(`investor.lists.monthly_metrics.cols.${c}`)}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {metrics.map((m) => (
                        <tr key={m.month}>
                          <th scope="row" className="py-1 text-start font-semibold">{month(locale, m.month)}</th>
                          <td>{m.revenue != null ? formatMoney(locale, toNum(m.revenue), row.currency) : "—"}</td>
                          <td>{m.customers != null ? nf(locale).format(toNum(m.customers)) : "—"}</td>
                          <td>{m.active_users != null ? nf(locale).format(toNum(m.active_users)) : "—"}</td>
                          <td>{m.burn != null ? formatMoney(locale, toNum(m.burn), row.currency) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {s.list === "funding_rounds" && rounds.length ? (
              <div className="space-y-2">
                <p className="text-sm font-semibold">{t("investor.lists.funding_rounds.title")}</p>
                <ul className="divide-y divide-line text-sm">
                  {rounds.map((r, i) => (
                    <li key={i} className="py-2">
                      <p className="font-semibold">
                        {t(`investor.options.past_round.${r.round}`)}
                        {r.month ? ` · ${month(locale, r.month)}` : ""}
                        {r.amount != null ? ` · ${formatMoney(locale, toNum(r.amount), row.currency)}` : ""}
                      </p>
                      <p className="text-muted">
                        {[r.instrument ? t(`investor.options.instrument.${r.instrument}`) : null,
                          r.post_money_valuation != null ? t("investor.panel.post_money", { value: formatMoney(locale, toNum(r.post_money_valuation), row.currency) }) : null,
                          r.lead_investor ? t("investor.panel.lead", { name: r.lead_investor }) : null,
                          r.investors].filter(Boolean).join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>
        );
      })}
    </section>
  );
}
