import Link from "next/link";
import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { operatorSetTalentHidden } from "@/lib/actions/talent";
import { getPublicCompanies, getSectors } from "@/lib/data";
import { ROLE_COLUMNS } from "@/lib/talent-data";
import { formatDate } from "@/lib/i18n";
import type { EquityRole, TalentProfile } from "@/lib/talent";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Badge, Card, Container, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { AdminNav } from "@/components/admin/admin-nav";
import { ContactLine, TalentFacts, shareLabel, type T } from "@/components/talent/talent-ui";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("admin.nav_talent") };
}

/**
 * Talent and roles are live without review. The platform team looks over what was added and can
 * hide a profile or a role (with a reason the owner sees), or show it again.
 */
export default async function AdminTalentPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const tt = t as unknown as T;
  await requireOperator(locale);
  const notice = one((await searchParams).notice);
  const supabase = await serverClient();
  const [{ data: people }, { data: roleRows }, { count: connCount }, sectors, companies] = await Promise.all([
    supabase.from("talent_profiles").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("equity_roles").select(ROLE_COLUMNS).order("created_at", { ascending: false }).limit(200),
    supabase.from("talent_connections").select("id", { count: "exact", head: true }),
    getSectors(),
    getPublicCompanies(),
  ]);
  const profiles = (people ?? []) as TalentProfile[];
  const roles = (roleRows ?? []) as EquityRole[];
  const companyName = new Map(companies.map((c) => [c.id, c.company_name]));
  const hideForm = (kind: "talent" | "role", id: string, hidden: boolean) => (
    <form action={operatorSetTalentHidden} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="hidden" value={hidden ? "true" : "false"} />
      {hidden ? <Input name="reason" placeholder={t("talent.admin.reason")} aria-label={t("talent.admin.reason")} maxLength={1000} className="max-w-xs" /> : null}
      <Button type="submit" size="sm" variant={hidden ? "danger" : "secondary"}>{hidden ? t("talent.admin.hide") : t("talent.admin.show")}</Button>
    </form>
  );

  return (
    <Container className="space-y-6">
      <PageHeader title={t("admin.nav_talent")} description={t("talent.admin.description")} />
      <AdminNav locale={locale} current="talent" />
      {notice === "hidden" || notice === "shown" || notice === "failed"
        ? <Alert tone={notice === "failed" ? "danger" : "success"}>{t(`talent.admin.notice.${notice}`)}</Alert> : null}
      <p className="text-sm text-muted">{t("talent.admin.counts", { people: profiles.length, roles: roles.length, connections: connCount ?? 0 })}</p>

      <section id="people" className="scroll-mt-24 space-y-3">
        <h2 className="text-lg font-bold">{t("talent.admin.people")}</h2>
        {profiles.length ? profiles.map((p) => (
          <Card key={p.user_id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-lg font-bold">{p.display_name}</p>
              <div className="flex gap-2">
                {p.hidden_at ? <Badge tone="danger">{t("talent.roles.hidden")}</Badge> : null}
                {!p.is_open ? <Badge>{t("talent.admin.paused")}</Badge> : null}
              </div>
            </div>
            <TalentFacts locale={locale} t={tt} person={p} sectors={sectors} />
            <ContactLine t={tt} email={p.contact_email} phone={p.phone} />
            {p.hidden_reason ? <p className="text-sm text-danger">{p.hidden_reason}</p> : null}
            <p className="text-xs text-muted">{t("talent.directory.joined", { date: formatDate(locale, p.created_at) })}</p>
            {hideForm("talent", p.user_id, !p.hidden_at)}
          </Card>
        )) : <p className="text-sm text-muted">{t("talent.admin.no_people")}</p>}
      </section>

      <section id="roles" className="scroll-mt-24 space-y-3">
        <h2 className="text-lg font-bold">{t("talent.admin.roles")}</h2>
        {roles.length ? roles.map((r) => (
          <Card key={r.id} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">
                {r.status === "open" && !r.hidden_at ? <Link href={`/${locale}/roles/${r.id}`} className="hover:underline">{r.title}</Link> : r.title}
                <span className="font-normal text-muted"> · {companyName.get(r.company_id) ?? t("talent.admin.private_company")}</span>
              </p>
              <div className="flex gap-2">
                <Badge tone="accent">{shareLabel(tt, r)}</Badge>
                {r.hidden_at ? <Badge tone="danger">{t("talent.roles.hidden")}</Badge> : r.status === "open" ? <Badge tone="success">{t("talent.roles.open")}</Badge> : <Badge>{t("talent.roles.closed")}</Badge>}
              </div>
            </div>
            <p className="line-clamp-3 whitespace-pre-line text-sm">{r.description}</p>
            {r.hidden_reason ? <p className="text-sm text-danger">{r.hidden_reason}</p> : null}
            {hideForm("role", r.id, !r.hidden_at)}
          </Card>
        )) : <p className="text-sm text-muted">{t("talent.admin.no_roles")}</p>}
      </section>
    </Container>
  );
}
