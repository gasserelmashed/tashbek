import Link from "next/link";
import { requireCompany } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getSectors } from "@/lib/data";
import { ROLE_COLUMNS } from "@/lib/talent-data";
import { setRoleStatus } from "@/lib/actions/talent";
import type { CompanyConnection, EquityRole } from "@/lib/talent";
import { formatDate } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Badge, Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { CompanyTabs } from "@/components/company/company-tabs";
import { ConnectionActions, ConnectionBadge, ContactLine, ProfileLinks, TalentFacts, shareLabel, type T } from "@/components/talent/talent-ui";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("talent.roles.title") };
}

const NOTICES: Record<string, "success" | "danger"> = {
  role_closed: "success", role_opened: "success", accepted: "success", declined: "success", withdrawn: "success", failed: "danger",
};

/** The company's roles offered for a share, and the people who applied or were invited. */
export default async function CompanyRolesPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const tt = t as unknown as T;
  const viewer = await requireCompany(locale);
  const supabase = await serverClient();
  const [{ data: roleRows }, { data: conRows }, sectors, sp] = await Promise.all([
    supabase.from("equity_roles").select(ROLE_COLUMNS).eq("company_id", viewer.company.id).order("created_at", { ascending: false }),
    supabase.rpc("my_company_talent_connections"),
    getSectors(),
    searchParams,
  ]);
  const roles = (roleRows ?? []) as EquityRole[];
  const connections = (conRows ?? []) as CompanyConnection[];
  const incoming = connections.filter((c) => c.status === "pending" && c.initiated_by === "talent");
  const rest = connections.filter((c) => !(c.status === "pending" && c.initiated_by === "talent"));
  const notice = one(sp.notice);
  const listed = viewer.company.is_public && viewer.company.status === "active";

  const person = (c: CompanyConnection) => (
    <Card key={c.id} className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg font-bold">
            <Link href={`/${locale}/talents/${c.talent_id}`} className="hover:text-primary hover:underline">{c.display_name}</Link>
          </p>
          <p className="text-sm text-muted">
            {c.role_title ?? t("talent.directory.no_specific_role")} · {t(c.initiated_by === "company" ? "talent.directory.you_reached_out" : "talent.directory.they_applied", { date: formatDate(locale, c.created_at) })}
          </p>
        </div>
        <ConnectionBadge t={tt} status={c.status} />
      </div>
      <TalentFacts locale={locale} t={tt} person={c} sectors={sectors} />
      {c.message ? <p className="whitespace-pre-line rounded-lg bg-bg p-3 text-sm">{c.message}</p> : null}
      <ProfileLinks t={tt} person={c} />
      <ContactLine t={tt} email={c.contact_email} phone={c.phone} />
      <ConnectionActions locale={locale} t={tt} id={c.id} side="company" mine={c.initiated_by === "company"} status={c.status} />
    </Card>
  );

  return (
    <Container className="max-w-4xl">
      <PageHeader
        title={t("talent.roles.title")}
        description={t("talent.roles.description")}
        actions={<Link href={`/${locale}/settings/company/roles/new`} className={buttonVariants({ size: "sm" })}>{t("talent.roles.add")}</Link>}
      />
      <CompanyTabs locale={locale} current="roles" labels={{ profile: t("investor.tabs.profile"), investors: t("investor.tabs.investors"), roles: t("talent.roles.tab"), nav: t("investor.tabs.nav") }} />
      {notice && NOTICES[notice] ? <Alert tone={NOTICES[notice]} className="mb-6">{tt(`talent.roles.notice.${notice}`)}</Alert> : null}
      {!listed ? <Alert tone="warning" className="mb-6">{t("talent.roles.not_listed")}</Alert> : null}

      <section id="people" aria-labelledby="people-title" className="mb-10 scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="people-title" className="text-xl font-bold">{t("talent.roles.people")}</h2>
          <Link href={`/${locale}/talents`} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("talent.roles.browse_people")}</Link>
        </div>
        {incoming.length ? (
          <div className="space-y-3">
            <h3 className="font-semibold">{t("talent.roles.waiting", { count: incoming.length })}</h3>
            {incoming.map(person)}
          </div>
        ) : null}
        {rest.length ? <div className="space-y-3">{rest.map(person)}</div> : null}
        {!connections.length ? <p className="text-sm text-muted">{t("talent.roles.no_people")}</p> : null}
      </section>

      <section id="roles" aria-labelledby="roles-title" className="scroll-mt-24 space-y-3">
        <h2 id="roles-title" className="text-xl font-bold">{t("talent.roles.your_roles")}</h2>
        {roles.length ? roles.map((r) => (
          <Card key={r.id} className="space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-lg font-bold">{r.title}</p>
                <p className="text-sm text-muted">{t(`talent.categories.${r.category}`)} · {t(`talent.work_modes.${r.work_mode}`)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone="accent">{shareLabel(tt, r)}</Badge>
                {r.hidden_at ? <Badge tone="danger">{t("talent.roles.hidden")}</Badge> : r.status === "open" ? <Badge tone="success">{t("talent.roles.open")}</Badge> : <Badge>{t("talent.roles.closed")}</Badge>}
              </div>
            </div>
            {r.hidden_at && r.hidden_reason ? <p className="text-sm text-danger">{r.hidden_reason}</p> : null}
            <p className="text-xs text-muted">{t("talent.roles.applicants", { count: connections.filter((c) => c.role_id === r.id && c.status !== "withdrawn").length })}</p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/${locale}/settings/company/roles/${r.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("talent.roles.edit")}</Link>
              {r.status === "open" && !r.hidden_at && listed ? <Link href={`/${locale}/roles/${r.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>{t("talent.roles.view_public")}</Link> : null}
              <form action={setRoleStatus}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value={r.status === "open" ? "closed" : "open"} />
                <Button type="submit" size="sm" variant="ghost">{r.status === "open" ? t("talent.roles.close") : t("talent.roles.reopen")}</Button>
              </form>
            </div>
          </Card>
        )) : (
          <EmptyState title={t("talent.roles.empty")} body={t("talent.roles.empty_body")}
            action={<Link href={`/${locale}/settings/company/roles/new`} className={buttonVariants()}>{t("talent.roles.add")}</Link>} />
        )}
      </section>
      <p className="mt-8 text-xs text-muted">{t("talent.legal_note")}</p>
    </Container>
  );
}
