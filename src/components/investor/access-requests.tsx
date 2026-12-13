import { decideInvestorAccess, setInvestorSharing } from "@/lib/actions/investor-account";
import type { AccessRequestForCompany } from "@/lib/investor-account";
import { countryName, formatDate, type Locale } from "@/lib/i18n";
import type { Sector } from "@/lib/types";
import { Alert, Badge, Card } from "../ui/card";
import { Button } from "../ui/button";
import { InvestorFacts } from "./investor-facts";

type T = (key: string, values?: Record<string, string | number>) => string;

const NOTICES: Record<string, "success" | "danger"> = {
  approved: "success", declined: "success", revoked: "success", sharing_on: "success", sharing_off: "success", failed: "danger",
};

/** The company's side: who asked to see its investor data, and whether every verified investor may. */
export function AccessRequestsSection({ locale, t, requests, sharing, notice, sectors }: {
  locale: Locale; t: T; requests: AccessRequestForCompany[]; sharing: boolean; notice?: string; sectors: Sector[];
}) {
  const pending = requests.filter((r) => r.status === "pending");
  const approved = requests.filter((r) => r.status === "approved");
  const past = requests.filter((r) => r.status === "declined" || r.status === "revoked");
  const hidden = <input type="hidden" name="locale" value={locale} />;
  const decide = (id: string, status: "approved" | "declined" | "revoked", label: string, variant: "primary" | "secondary" | "ghost") => (
    <form action={decideInvestorAccess}>
      {hidden}<input type="hidden" name="request_id" value={id} /><input type="hidden" name="status" value={status} />
      <Button type="submit" size="sm" variant={variant}>{label}</Button>
    </form>
  );
  return (
    <section id="access" aria-labelledby="access-title" className="mt-10 space-y-4 scroll-mt-24">
      <div>
        <h2 id="access-title" className="text-xl font-bold">{t("investorAccount.company.title")}</h2>
        <p className="text-sm text-muted">{t("investorAccount.company.description")}</p>
      </div>
      {notice && NOTICES[notice] ? <Alert tone={NOTICES[notice]}>{t(`investorAccount.company.notice.${notice}`)}</Alert> : null}

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-xl space-y-1">
          <p className="font-semibold">{t("investorAccount.company.sharing_title")}</p>
          <p className="text-sm text-muted">{t(sharing ? "investorAccount.company.sharing_on" : "investorAccount.company.sharing_off")}</p>
        </div>
        <form action={setInvestorSharing}>
          {hidden}<input type="hidden" name="share" value={String(!sharing)} />
          <Button type="submit" size="sm" variant="secondary">{t(sharing ? "investorAccount.company.sharing_turn_off" : "investorAccount.company.sharing_turn_on")}</Button>
        </form>
      </Card>

      <div className="space-y-3">
        <h3 className="font-bold">{t("investorAccount.company.pending", { count: pending.length })}</h3>
        {pending.length ? pending.map((r) => (
          <Card key={r.id} className="space-y-3">
            <InvestorFacts inv={r} locale={locale} t={t} sectors={sectors} />
            {r.message ? <blockquote className="border-s-4 border-line ps-3 text-sm whitespace-pre-line">{r.message}</blockquote> : null}
            <p className="text-xs text-muted">{t("investorAccount.company.asked_on", { date: formatDate(locale, r.created_at) })}</p>
            {r.investor_verified ? (
              <div className="flex flex-wrap gap-2">
                {decide(r.id, "approved", t("investorAccount.company.approve"), "primary")}
                {decide(r.id, "declined", t("investorAccount.company.decline"), "secondary")}
              </div>
            ) : <p className="text-sm text-muted">{t("investorAccount.company.not_verified_now")}</p>}
          </Card>
        )) : <p className="text-sm text-muted">{t("investorAccount.company.none_pending")}</p>}
      </div>

      {approved.length ? (
        <div className="space-y-2">
          <h3 className="font-bold">{t("investorAccount.company.approved", { count: approved.length })}</h3>
          <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
            {approved.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span>
                  <span className="font-semibold">{r.display_name}</span>
                  {r.firm_name ? ` · ${r.firm_name}` : ""} · {countryName(locale, r.country)}
                  {r.decided_at ? <span className="ms-2 text-xs text-muted">{t("investorAccount.company.since", { date: formatDate(locale, r.decided_at) })}</span> : null}
                </span>
                {decide(r.id, "revoked", t("investorAccount.company.revoke"), "ghost")}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {past.length ? (
        <details className="rounded-lg border border-line p-3 text-sm">
          <summary className="cursor-pointer font-semibold">{t("investorAccount.company.past", { count: past.length })}</summary>
          <ul className="mt-2 divide-y divide-line">
            {past.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{r.display_name}{r.firm_name ? ` · ${r.firm_name}` : ""} <Badge className="ms-1">{t(`investorAccount.company.status.${r.status as "declined"}`)}</Badge></span>
                {r.investor_verified ? decide(r.id, "approved", t("investorAccount.company.approve"), "secondary") : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
