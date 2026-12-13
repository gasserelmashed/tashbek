import Link from "next/link";
import { Lock } from "lucide-react";
import { requestInvestorAccess } from "@/lib/actions/investor-account";
import type { AccessStatus } from "@/lib/investor-account";
import { formatDate, type Locale } from "@/lib/i18n";
import { Alert, Badge, Card } from "../ui/card";
import { Button, buttonVariants } from "../ui/button";
import { Label, Textarea } from "../ui/form";

type T = (key: string, values?: Record<string, string | number>) => string;

const NOTICE_TONE: Record<string, "success" | "danger" | "info"> = {
  sent: "success", approved: "success", too_many: "danger", not_verified: "danger", company_missing: "danger",
  own_company: "danger", recently_declined: "danger", failed: "danger",
};

/**
 * What an investor sees on a company page about the company's investor data: ask for it, wait, or
 * (once allowed) a short note above the data itself. The database decides what they can read.
 */
export function InvestorAccessBox({ locale, t, companyId, slug, investorStatus, request, canView, shared, notice, hasData }: {
  locale: Locale; t: T; companyId: string; slug: string;
  investorStatus: "pending" | "approved" | "rejected";
  request: { status: AccessStatus; created_at: string; decided_at: string | null } | null;
  canView: boolean; shared: boolean; notice?: string; hasData?: boolean;
}) {
  const noticeAlert = notice && NOTICE_TONE[notice]
    ? <Alert tone={NOTICE_TONE[notice]}>{t(`investorAccount.access.notice.${notice}`)}</Alert>
    : null;

  let body: React.ReactNode;
  if (investorStatus !== "approved") {
    body = (
      <>
        <p className="text-sm text-muted">{t(investorStatus === "pending" ? "investorAccount.access.wait_review" : "investorAccount.access.rejected")}</p>
        <Link href={`/${locale}/investor`} className={buttonVariants({ size: "sm", variant: "secondary" })}>{t("investorAccount.access.my_account")}</Link>
      </>
    );
  } else if (canView) {
    body = (
      <p className="text-sm text-muted">
        {t(shared ? "investorAccount.access.shared_with_all" : "investorAccount.access.allowed")}
        {hasData ? null : ` ${t("investorAccount.access.no_data")}`}
      </p>
    );
  } else if (request?.status === "pending") {
    body = <p className="text-sm text-muted">{t("investorAccount.access.pending", { date: formatDate(locale, request.created_at) })}</p>;
  } else {
    const blocked = request && (request.status === "declined" || request.status === "revoked");
    body = (
      <>
        <p className="text-sm text-muted">{t(blocked ? "investorAccount.access.declined" : "investorAccount.access.intro")}</p>
        <form action={requestInvestorAccess} className="space-y-3">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="company_id" value={companyId} />
          <div className="space-y-1.5">
            <Label htmlFor="access-message">{t("investorAccount.access.message_label")} <span className="text-xs font-normal text-muted">({t("common.optional")})</span></Label>
            <Textarea id="access-message" name="message" rows={3} maxLength={600} placeholder={t("investorAccount.access.message_placeholder")} />
          </div>
          <Button type="submit" size="sm">{t("investorAccount.access.request")}</Button>
          <p className="text-xs text-muted">{t("investorAccount.access.what_they_see")}</p>
        </form>
      </>
    );
  }

  return (
    <Card id="investor-access" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">{t("investorAccount.access.title")}</h2>
        {canView ? <Badge tone="success">{t("investorAccount.access.badge_allowed")}</Badge> : <Badge tone="warning"><Lock className="size-3" aria-hidden="true" /> {t("investorAccount.access.badge_private")}</Badge>}
      </div>
      {noticeAlert}
      {body}
    </Card>
  );
}
