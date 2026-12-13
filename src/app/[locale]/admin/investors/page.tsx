import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { decideInvestorApplication } from "@/lib/actions/investor-account";
import { getSectors } from "@/lib/data";
import { formatDate } from "@/lib/i18n";
import type { InvestorAccount } from "@/lib/investor-account";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Badge, Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { AdminNav } from "@/components/admin/admin-nav";
import { InvestorFacts } from "@/components/investor/investor-facts";

const NOTICES = ["approved", "rejected", "pending", "failed"] as const;

/** The platform team reviews investor accounts: approve, reject with a note, or put back to review. */
export default async function AdminInvestorsPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const notice = one((await searchParams).notice);
  const supabase = await serverClient();
  const [{ data }, sectors] = await Promise.all([
    supabase.from("investor_profiles").select("*").order("created_at", { ascending: false }).limit(200),
    getSectors(),
  ]);
  const all = (data ?? []) as InvestorAccount[];
  const pending = all.filter((i) => i.status === "pending");
  const approved = all.filter((i) => i.status === "approved");
  const rejected = all.filter((i) => i.status === "rejected");
  const tt = t as unknown as Parameters<typeof InvestorFacts>[0]["t"];
  const hidden = <input type="hidden" name="locale" value={locale} />;
  const setStatus = (userId: string, status: "approved" | "rejected" | "pending", label: string, variant: "primary" | "secondary" | "ghost") => (
    <form action={decideInvestorApplication}>
      {hidden}<input type="hidden" name="user_id" value={userId} /><input type="hidden" name="status" value={status} />
      <Button type="submit" size="sm" variant={variant}>{label}</Button>
    </form>
  );

  return (
    <Container className="space-y-6">
      <PageHeader title={t("admin.nav_investors")} description={t("investorAccount.admin.description")} />
      <AdminNav locale={locale} current="investors" />
      {notice && (NOTICES as readonly string[]).includes(notice)
        ? <Alert tone={notice === "failed" ? "danger" : "success"}>{t(`investorAccount.admin.notice.${notice as "approved"}`)}</Alert> : null}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t("investorAccount.admin.pending", { count: pending.length })}</h2>
        {pending.length ? pending.map((i) => (
          <Card key={i.user_id} className="space-y-3">
            <InvestorFacts inv={i} locale={locale} t={tt} sectors={sectors} />
            <p className="text-xs text-muted">{t("investorAccount.admin.applied_on", { date: formatDate(locale, i.updated_at) })}</p>
            <div className="grid gap-3 border-t border-line pt-3 md:grid-cols-2">
              <form action={decideInvestorApplication} className="space-y-2">
                {hidden}<input type="hidden" name="user_id" value={i.user_id} /><input type="hidden" name="status" value="approved" />
                <Button type="submit">{t("investorAccount.admin.approve")}</Button>
                <p className="text-xs text-muted">{t("investorAccount.admin.approve_hint")}</p>
              </form>
              <form action={decideInvestorApplication} className="space-y-2">
                {hidden}<input type="hidden" name="user_id" value={i.user_id} /><input type="hidden" name="status" value="rejected" />
                <label className="block text-sm"><span className="sr-only">{t("investorAccount.admin.reject_note")}</span>
                  <Textarea name="decision_note" rows={2} maxLength={2000} placeholder={t("investorAccount.admin.reject_note")} /></label>
                <input type="hidden" name="notify" value="off" />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notify" value="on" defaultChecked className="size-5" />{t("investorAccount.admin.notify")}</label>
                <Button type="submit" variant="secondary">{t("investorAccount.admin.reject")}</Button>
              </form>
            </div>
          </Card>
        )) : <EmptyState title={t("investorAccount.admin.none_pending")} />}
      </section>

      {approved.length ? (
        <section className="space-y-2">
          <h2 className="text-lg font-bold">{t("investorAccount.admin.approved", { count: approved.length })}</h2>
          <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
            {approved.map((i) => (
              <li key={i.user_id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span><span className="font-semibold">{i.display_name}</span>{i.firm_name ? ` · ${i.firm_name}` : ""} · <span dir="ltr">{i.contact_email}</span>
                  <Badge className="ms-2">{t(`investorAccount.kinds.${i.kind}`)}</Badge></span>
                {setStatus(i.user_id, "pending", t("investorAccount.admin.suspend"), "ghost")}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">{t("investorAccount.admin.suspend_hint")}</p>
        </section>
      ) : null}

      {rejected.length ? (
        <details className="rounded-lg border border-line p-3 text-sm">
          <summary className="cursor-pointer font-semibold">{t("investorAccount.admin.rejected", { count: rejected.length })}</summary>
          <ul className="mt-2 divide-y divide-line">
            {rejected.map((i) => (
              <li key={i.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{i.display_name} · <span dir="ltr">{i.contact_email}</span>{i.decision_note ? <span className="block text-xs text-muted">{i.decision_note}</span> : null}</span>
                {setStatus(i.user_id, "approved", t("investorAccount.admin.approve"), "secondary")}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Container>
  );
}
