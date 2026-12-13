import Link from "next/link";
import { BadgeCheck, Clock, Lock } from "lucide-react";
import { requireInvestor } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getPublicCompanies, getSectors } from "@/lib/data";
import { formatDate } from "@/lib/i18n";
import type { AccessStatus, InvestorAccount } from "@/lib/investor-account";
import { pageI18n } from "@/lib/page";
import { Alert, Badge, Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { CompanyCard } from "@/components/companies/company-card";
import { InvestorFacts } from "@/components/investor/investor-facts";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("investorAccount.home.title") };
}

type RequestRow = { id: string; company_id: string; status: AccessStatus; created_at: string; decided_at: string | null };

const STATUS_TONE: Record<AccessStatus, "warning" | "success" | "neutral"> = { pending: "warning", approved: "success", declined: "neutral", revoked: "neutral" };

/** The investor's home: review status, startups that fit their focus, and the data requests they sent. */
export default async function InvestorHomePage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireInvestor(locale);
  const supabase = await serverClient();
  const [{ data: profileRow }, { data: reqRows }, companies, sectors] = await Promise.all([
    supabase.from("investor_profiles").select("*").eq("user_id", viewer.id).single(),
    supabase.from("investor_access_requests").select("id,company_id,status,created_at,decided_at").eq("investor_id", viewer.id).order("created_at", { ascending: false }),
    getPublicCompanies(),
    getSectors(),
  ]);
  const inv = profileRow as InvestorAccount;
  const requests = (reqRows ?? []) as RequestRow[];
  const byId = new Map(companies.map((c) => [c.id, c]));
  const fits = companies.filter((c) =>
    (!inv.sectors.length || c.sectors.some((s) => inv.sectors.includes(s))) &&
    (!inv.geographies.length || inv.geographies.includes(c.country)),
  );
  const shown = (fits.length ? fits : companies).slice(0, 9);
  const tt = t as unknown as Parameters<typeof InvestorFacts>[0]["t"];

  return (
    <Container className="space-y-8">
      <PageHeader
        title={t("investorAccount.home.title")}
        description={t("investorAccount.home.description", { name: inv.display_name })}
        actions={<Link href={`/${locale}/investor/profile`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("investorAccount.home.edit_profile")}</Link>}
      />

      {inv.status === "pending" ? (
        <Alert tone="info" title={t("investorAccount.status.pending_title")}>{t("investorAccount.status.pending_body")}</Alert>
      ) : inv.status === "rejected" ? (
        <Alert tone="warning" title={t("investorAccount.status.rejected_title")}>
          {inv.decision_note ? <span className="block whitespace-pre-line">{inv.decision_note}</span> : null}
          <span className="block">{t("investorAccount.status.rejected_body")}</span>
        </Alert>
      ) : (
        <Alert tone="success" title={t("investorAccount.status.approved_title")}>{t("investorAccount.status.approved_body")}</Alert>
      )}

      <section className="grid gap-4 md:grid-cols-3" aria-label={t("investorAccount.home.how_label")}>
        {[
          { icon: BadgeCheck, title: t("investorAccount.home.how_1_title"), body: t("investorAccount.home.how_1_body") },
          { icon: Lock, title: t("investorAccount.home.how_2_title"), body: t("investorAccount.home.how_2_body") },
          { icon: Clock, title: t("investorAccount.home.how_3_title"), body: t("investorAccount.home.how_3_body") },
        ].map(({ icon: Icon, title, body }) => (
          <Card key={title} className="space-y-1.5">
            <Icon className="size-5 text-primary" aria-hidden="true" />
            <h2 className="font-bold">{title}</h2>
            <p className="text-sm text-muted">{body}</p>
          </Card>
        ))}
      </section>

      <section className="space-y-3" aria-labelledby="my-requests">
        <h2 id="my-requests" className="text-xl font-bold">{t("investorAccount.home.requests_title")}</h2>
        {requests.length ? (
          <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
            {requests.map((r) => {
              const c = byId.get(r.company_id);
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  {c ? <Link href={`/${locale}/companies/${c.slug}#investor-access`} className="font-semibold text-primary hover:underline">{c.company_name}</Link>
                    : <span className="text-muted">{t("investorAccount.home.company_hidden")}</span>}
                  <span className="flex items-center gap-2 text-xs text-muted">
                    {formatDate(locale, r.decided_at ?? r.created_at)}
                    <Badge tone={STATUS_TONE[r.status]}>{t(`investorAccount.home.request_status.${r.status}`)}</Badge>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-muted">{t("investorAccount.home.no_requests")}</p>}
      </section>

      <section className="space-y-3" aria-labelledby="fits">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="fits" className="text-xl font-bold">{t(fits.length ? "investorAccount.home.fits_title" : "investorAccount.home.latest_title")}</h2>
            <p className="text-sm text-muted">{t(fits.length ? "investorAccount.home.fits_body" : "investorAccount.home.latest_body")}</p>
          </div>
          <Link href={`/${locale}/companies`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("investorAccount.home.browse_all")}</Link>
        </div>
        {shown.length ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {shown.map((c) => <CompanyCard key={c.id} c={c} locale={locale} sectors={sectors} />)}
          </div>
        ) : <EmptyState title={t("investorAccount.home.no_companies")} />}
      </section>

      <details className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
        <summary className="cursor-pointer font-semibold">{t("investorAccount.home.my_profile")}</summary>
        <div className="mt-3"><InvestorFacts inv={inv} locale={locale} t={tt} sectors={sectors} /></div>
      </details>
    </Container>
  );
}
