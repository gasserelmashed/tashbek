import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { addOrganizationMember, createOrganization, removeOrganizationMember, setOrganizationPublishing } from "@/lib/actions/operator";
import { adminInviteToOrg, approveOrgApplication, rejectOrgApplication, revokeInvite } from "@/lib/actions/onboarding";
import { countryName, formatDate } from "@/lib/i18n";
import type { OrgApplication } from "@/lib/types";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Badge, Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { AdminNav } from "@/components/admin/admin-nav";

type OrgRow = {
  id: string; name: string; website: string | null; can_publish: boolean;
  members: { user_id: string; role: "admin" | "member"; profile: { email: string | null } | null }[];
  opportunities: { id: string; status: string }[];
  invites: { id: string; email: string; role: "admin" | "member"; accepted_at: string | null; revoked_at: string | null; expires_at: string }[];
};

const NOTICES = ["org_created", "org_updated", "member_added", "member_removed", "approved_sent", "rejected", "rejected_sent", "invite_sent", "invite_revoked"];

export default async function AdminOrganizationsPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const notice = one((await searchParams).notice);
  const supabase = await serverClient();
  const { data } = await supabase.from("organizations")
    .select("id,name,website,can_publish,members:organization_members!organization_members_organization_id_fkey(user_id,role,profile:profiles!organization_members_user_id_fkey(email)),opportunities(id,status),invites:organization_invites(id,email,role,accepted_at,revoked_at,expires_at)")
    .order("name");
  const orgs = (data ?? []) as unknown as OrgRow[];
  const { data: appRows } = await supabase.from("organization_applications").select("*").order("created_at", { ascending: false }).limit(50);
  const applications = (appRows ?? []) as OrgApplication[];
  const pending = applications.filter((a) => a.status === "pending");
  const decided = applications.filter((a) => a.status !== "pending").slice(0, 10);
  const hidden = <input type="hidden" name="locale" value={locale} />;

  return (
    <Container className="space-y-6">
      <PageHeader title={t("admin.nav_organizations")} description={t("admin.orgs_description")} />
      <AdminNav locale={locale} current="organizations" />
      {notice ? <Alert tone={NOTICES.includes(notice) ? "success" : "danger"}>{t(`admin.org_notices.${notice as "org_created"}`)}</Alert> : null}

      <section className="space-y-3" aria-labelledby="applications">
        <h2 id="applications" className="text-lg font-bold">{t("admin.apps_title", { count: pending.length })}</h2>
        {pending.length ? pending.map((a) => (
          <Card key={a.id} className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold">{a.org_name}</h3>
                <p className="text-sm text-muted">
                  {t(`enums.org_kind.${a.kind}`)} · {countryName(locale, a.country)}{a.city ? ` · ${a.city}` : ""} · {t("admin.apps_received", { date: formatDate(locale, a.created_at) })}
                </p>
                {a.website ? <a href={a.website} className="text-sm text-primary hover:underline" dir="ltr" target="_blank" rel="noopener noreferrer">{a.website}</a> : null}
              </div>
              <Badge tone="warning">{t("admin.apps_pending")}</Badge>
            </div>
            <p className="whitespace-pre-line text-sm">{a.description}</p>
            {a.programs ? <p className="whitespace-pre-line text-sm"><span className="font-semibold">{t("admin.apps_programs")}: </span>{a.programs}</p> : null}
            <p className="text-sm">
              <span className="font-semibold">{a.contact_name}</span>{a.contact_role ? ` (${a.contact_role})` : ""} · <span dir="ltr">{a.contact_email}</span>
              {a.contact_phone ? <> · <span dir="ltr">{a.contact_phone}</span></> : null}
              {a.applicant_id ? <span className="ms-2 text-xs text-muted">{t("admin.apps_signed_in")}</span> : null}
            </p>
            <div className="grid gap-3 border-t border-line pt-3 md:grid-cols-2">
              <form action={approveOrgApplication} className="space-y-2">
                {hidden}<input type="hidden" name="application_id" value={a.id} />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="can_publish" className="size-5" />{t("admin.org_can_publish")}</label>
                <Button type="submit">{t("admin.apps_approve")}</Button>
                <p className="text-xs text-muted">{t("admin.apps_approve_hint", { email: a.contact_email })}</p>
              </form>
              <form action={rejectOrgApplication} className="space-y-2">
                {hidden}<input type="hidden" name="application_id" value={a.id} />
                <label className="block text-sm"><span className="sr-only">{t("admin.apps_reject_note")}</span>
                  <Textarea name="decision_note" rows={2} maxLength={2000} placeholder={t("admin.apps_reject_note")} /></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notify" defaultChecked className="size-5" />{t("admin.apps_notify")}</label>
                <Button type="submit" variant="secondary">{t("admin.apps_reject")}</Button>
              </form>
            </div>
          </Card>
        )) : <p className="text-sm text-muted">{t("admin.apps_none")}</p>}
        {decided.length ? (
          <details className="rounded-lg border border-line p-3 text-sm">
            <summary className="cursor-pointer font-semibold">{t("admin.apps_decided")}</summary>
            <ul className="mt-2 divide-y divide-line">
              {decided.map((a) => (
                <li key={a.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                  <span>{a.org_name} · <span dir="ltr">{a.contact_email}</span></span>
                  <Badge tone={a.status === "approved" ? "success" : "neutral"}>{t(`admin.apps_status.${a.status as "approved"}`)}</Badge>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>

      <Card>
        <h2 className="mb-3 font-bold">{t("admin.org_new")}</h2>
        <form action={createOrganization} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-center">
          {hidden}
          <label><span className="sr-only">{t("admin.org_name")}</span><Input name="name" required minLength={2} maxLength={160} placeholder={t("admin.org_name")} /></label>
          <label><span className="sr-only">{t("admin.org_website")}</span><Input name="website" type="url" dir="ltr" placeholder="https://" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="can_publish" className="size-5" />{t("admin.org_can_publish")}</label>
          <Button type="submit">{t("admin.org_create")}</Button>
        </form>
      </Card>

      {orgs.length ? orgs.map((o) => (
        <Card key={o.id} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">{o.name}</h2>
              {o.website ? <a href={o.website} className="text-sm text-primary hover:underline" dir="ltr" target="_blank" rel="noopener noreferrer">{o.website}</a> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{t("admin.org_programs", { count: o.opportunities.length })}</Badge>
              <Badge tone={o.can_publish ? "success" : "warning"}>{o.can_publish ? t("admin.org_publishes") : t("admin.org_reviewed")}</Badge>
              <form action={setOrganizationPublishing}>
                {hidden}<input type="hidden" name="organization_id" value={o.id} /><input type="hidden" name="can_publish" value={String(!o.can_publish)} />
                <Button type="submit" size="sm" variant="secondary">{o.can_publish ? t("admin.org_require_review") : t("admin.org_allow_publish")}</Button>
              </form>
            </div>
          </div>
          <div>
            <h3 className="mb-1 text-sm font-semibold">{t("admin.org_members")}</h3>
            {o.members.length ? (
              <ul className="divide-y divide-line text-sm">
                {o.members.map((m) => (
                  <li key={m.user_id} className="flex items-center justify-between gap-2 py-1.5">
                    <span><span dir="ltr">{m.profile?.email ?? m.user_id}</span>
                      <Badge className="ms-2" tone={m.role === "admin" ? "primary" : "neutral"}>{t(m.role === "admin" ? "team.role_admin" : "team.role_member")}</Badge></span>
                    <form action={removeOrganizationMember}>
                      {hidden}<input type="hidden" name="organization_id" value={o.id} /><input type="hidden" name="user_id" value={m.user_id} />
                      <Button type="submit" size="sm" variant="ghost">{t("common.remove")}</Button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">{t("admin.org_no_members")}</p>}
          </div>
          {o.invites.filter((i) => !i.accepted_at && !i.revoked_at).length ? (
            <div>
              <h3 className="mb-1 text-sm font-semibold">{t("admin.org_pending_invites")}</h3>
              <ul className="divide-y divide-line text-sm">
                {o.invites.filter((i) => !i.accepted_at && !i.revoked_at).map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span><span dir="ltr">{i.email}</span> <span className="text-xs text-muted">· {t(i.role === "admin" ? "team.role_admin" : "team.role_member")} · {t("team.expires", { date: formatDate(locale, i.expires_at) })}</span></span>
                    <form action={revokeInvite}>
                      {hidden}<input type="hidden" name="organization_id" value={o.id} /><input type="hidden" name="invite_id" value={i.id} /><input type="hidden" name="from" value="admin" />
                      <Button type="submit" size="sm" variant="ghost">{t("team.revoke")}</Button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <form action={adminInviteToOrg} className="flex flex-wrap items-center gap-2">
            {hidden}<input type="hidden" name="organization_id" value={o.id} />
            <label className="grow"><span className="sr-only">{t("team.email")}</span><Input name="email" type="email" dir="ltr" required placeholder={t("admin.org_invite_email")} /></label>
            <label><span className="sr-only">{t("team.role")}</span><Select name="role" defaultValue="admin">
              <option value="admin">{t("team.role_admin")}</option><option value="member">{t("team.role_member")}</option></Select></label>
            <Button type="submit" size="sm">{t("team.send_invite")}</Button>
          </form>
          <p className="text-xs text-muted">{t("admin.org_invite_hint")}</p>
          <details className="text-sm">
            <summary className="cursor-pointer text-xs text-muted">{t("admin.org_link_existing")}</summary>
            <form action={addOrganizationMember} className="mt-2 flex flex-wrap items-center gap-2">
              {hidden}<input type="hidden" name="organization_id" value={o.id} />
              <label className="grow"><span className="sr-only">{t("admin.org_member_email")}</span><Input name="email" type="email" dir="ltr" required placeholder={t("admin.org_member_email")} /></label>
              <Button type="submit" size="sm" variant="secondary">{t("admin.org_add_member")}</Button>
            </form>
            <p className="mt-1 text-xs text-muted">{t("admin.org_member_hint")}</p>
          </details>
        </Card>
      )) : <EmptyState title={t("admin.org_none")} />}
    </Container>
  );
}
