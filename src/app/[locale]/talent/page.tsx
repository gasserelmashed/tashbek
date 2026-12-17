import Link from "next/link";
import { requireTalent } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getOpenRoles } from "@/lib/talent-data";
import { byFit, fitScore, type TalentConnection, type TalentProfile } from "@/lib/talent";
import { formatDate } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ConnectionActions, ConnectionBadge, ContactLine, RoleListItem, type T } from "@/components/talent/talent-ui";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("talent.home.title") };
}

const NOTICES: Record<string, "success" | "danger"> = { accepted: "success", declined: "success", withdrawn: "success", failed: "danger" };

/** The talent's home: invitations from startups, their applications, and roles that fit them. */
export default async function TalentHomePage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const tt = t as unknown as T;
  const viewer = await requireTalent(locale);
  const supabase = await serverClient();
  const [{ data: p }, { data: c }, roles, sp] = await Promise.all([
    supabase.from("talent_profiles").select("*").eq("user_id", viewer.id).single(),
    supabase.rpc("my_talent_connections"),
    getOpenRoles(),
    searchParams,
  ]);
  const me = p as TalentProfile;
  const connections = (c ?? []) as TalentConnection[];
  const invitations = connections.filter((x) => x.initiated_by === "company" && x.status === "pending");
  const others = connections.filter((x) => !(x.initiated_by === "company" && x.status === "pending"));
  const taken = new Set(connections.filter((x) => x.role_id && x.status !== "withdrawn").map((x) => x.role_id));
  const fit = (r: (typeof roles)[number]) => fitScore(me, { ...r, sectors: r.company?.sectors });
  const fitting = byFit(roles.filter((r) => !taken.has(r.id)), fit, (r) => r.created_at).filter((r) => fit(r) >= 45).slice(0, 6);
  const notice = one(sp.notice);

  const connectionCard = (x: TalentConnection) => (
    <Card key={x.id} className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-bold">
            <Link href={`/${locale}/companies/${x.company_slug}`} className="hover:text-primary hover:underline">{x.company_name}</Link>
            {x.role_title ? <span className="font-normal text-muted"> · {x.role_id ? <Link href={`/${locale}/roles/${x.role_id}`} className="hover:underline">{x.role_title}</Link> : x.role_title}</span> : null}
          </p>
          <p className="text-sm text-muted">{x.one_liner}</p>
        </div>
        <ConnectionBadge t={tt} status={x.status} />
      </div>
      <p className="text-xs text-muted">
        {t(x.initiated_by === "talent" ? "talent.home.you_applied" : "talent.home.they_invited", { date: formatDate(locale, x.created_at) })}
      </p>
      {x.message ? <p className="whitespace-pre-line rounded-lg bg-bg p-3 text-sm">{x.message}</p> : null}
      {x.contact_email || x.phone ? (
        <div className="space-y-1">
          <p className="text-sm">{t("talent.home.founder", { name: x.founder_name })}</p>
          <ContactLine t={tt} email={x.contact_email} phone={x.phone} />
        </div>
      ) : null}
      <ConnectionActions locale={locale} t={tt} id={x.id} side="talent" mine={x.initiated_by === "talent"} status={x.status} />
    </Card>
  );

  return (
    <Container className="space-y-6">
      <PageHeader
        title={t("talent.home.title")}
        description={t("talent.home.description", { name: me.display_name })}
        actions={<Link href={`/${locale}/talent/profile`} className={buttonVariants({ variant: "secondary", size: "sm" })}>{t("talent.home.edit_profile")}</Link>}
      />
      {me.hidden_at ? (
        <Alert tone="warning" title={t("talent.home.hidden_title")}>
          {me.hidden_reason ? <span className="block whitespace-pre-line">{me.hidden_reason}</span> : null}
          <span className="block">{t("talent.home.hidden_body")}</span>
        </Alert>
      ) : !me.is_open ? (
        <Alert tone="info" title={t("talent.home.paused_title")}>{t("talent.home.paused_body")}</Alert>
      ) : (
        <Alert tone="success" title={t("talent.home.live_title")}>{t("talent.home.live_body")}</Alert>
      )}
      {notice && NOTICES[notice] ? <Alert tone={NOTICES[notice]}>{tt(`talent.home.notice.${notice}`)}</Alert> : null}

      <section id="invitations" aria-labelledby="inv-title" className="scroll-mt-24 space-y-3">
        <h2 id="inv-title" className="text-xl font-bold">{t("talent.home.invitations")}</h2>
        {invitations.length ? invitations.map(connectionCard) : <p className="text-sm text-muted">{t("talent.home.no_invitations")}</p>}
      </section>

      <section id="connections" aria-labelledby="con-title" className="scroll-mt-24 space-y-3">
        <span id="applications" className="block scroll-mt-24" />
        <h2 id="con-title" className="text-xl font-bold">{t("talent.home.applications")}</h2>
        {others.length ? others.map(connectionCard) : <p className="text-sm text-muted">{t("talent.home.no_applications")}</p>}
      </section>

      <section aria-labelledby="fit-title" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="fit-title" className="text-xl font-bold">{t("talent.home.fitting")}</h2>
          <Link href={`/${locale}/roles`} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("talent.home.all_roles")}</Link>
        </div>
        {fitting.length ? (
          <div className="space-y-3">{fitting.map((r) => <RoleListItem key={r.id} locale={locale} t={tt} role={r} fit={fit(r)} />)}</div>
        ) : (
          <EmptyState title={t("talent.home.no_fitting")} body={t("talent.home.no_fitting_body")} />
        )}
      </section>
      <p className="text-xs text-muted">{t("talent.legal_note")}</p>
    </Container>
  );
}
