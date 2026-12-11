import Link from "next/link";
import { requireOrgMember } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { inviteTeammate, removeTeamMember, resendInvite, revokeInvite, setTeamRole } from "@/lib/actions/onboarding";
import { formatDate } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import type { OrgMemberRole } from "@/lib/types";
import { Alert, Badge, Card, Container, PageHeader } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { OrgSwitcher } from "@/components/org/org-ui";

const isPast = (iso: string) => new Date(iso).getTime() < Date.now();

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("team.title") };
}

const GOOD = ["invite_sent", "invite_revoked", "member_removed", "role_updated"];
const NOTICES = [...GOOD, "invite_email_failed", "member_exists", "invalid_email", "too_many", "invite_failed", "forbidden", "last_admin", "remove_failed", "role_failed"];

type Member = { user_id: string; email: string | null; role: OrgMemberRole; joined_at: string };
type Invite = { id: string; email: string; role: OrgMemberRole; created_at: string; expires_at: string };

/** The accelerator's team: who has access, open invitations, and (for admins) inviting by email. */
export default async function OrgTeamPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const sp = await searchParams;
  const { viewer, org } = await requireOrgMember(locale, one(sp.org));
  const notice = NOTICES.find((n) => n === one(sp.notice));
  const isAdmin = org.role === "admin";
  const supabase = await serverClient();
  const [{ data: team }, { data: invites }] = await Promise.all([
    supabase.rpc("org_team", { p_org: org.id }),
    isAdmin
      ? supabase.from("organization_invites").select("id,email,role,created_at,expires_at")
          .eq("organization_id", org.id).is("accepted_at", null).is("revoked_at", null).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  const members = (team ?? []) as Member[];
  const open = (invites ?? []) as Invite[];
  const hidden = <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="organization_id" value={org.id} /></>;

  return (
    <Container className="space-y-6">
      <OrgSwitcher locale={locale} orgs={viewer.organizations} current={org.id} path="/org/team" />
      <PageHeader title={t("team.title")} description={t("team.description", { org: org.name })}
        actions={<Link href={`/${locale}/org?org=${org.id}`} className={buttonVariants({ variant: "secondary" })}>{t("team.back")}</Link>} />
      {notice ? <Alert tone={GOOD.includes(notice) ? "success" : "danger"}>{t(`team.notices.${notice as "invite_sent"}`)}</Alert> : null}

      {isAdmin ? (
        <Card className="space-y-3">
          <h2 className="font-bold">{t("team.invite_title")}</h2>
          <p className="text-sm text-muted">{t("team.invite_hint")}</p>
          <form action={inviteTeammate} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            {hidden}
            <label className="space-y-1.5"><span className="block text-sm font-semibold">{t("team.email")}</span>
              <Input name="email" type="email" inputMode="email" dir="ltr" required placeholder="name@organization.com" /></label>
            <label className="space-y-1.5"><span className="block text-sm font-semibold">{t("team.role")}</span>
              <Select name="role" defaultValue="member">
                <option value="member">{t("team.role_member")}</option>
                <option value="admin">{t("team.role_admin")}</option>
              </Select></label>
            <Button type="submit">{t("team.send_invite")}</Button>
          </form>
          <p className="text-xs text-muted">{t("team.roles_explained")}</p>
        </Card>
      ) : null}

      <Card className="space-y-3">
        <h2 className="font-bold">{t("team.members", { count: members.length })}</h2>
        <ul className="divide-y divide-line">
          {members.map((m) => {
            const me = m.user_id === viewer.id;
            return (
              <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold" dir="ltr">{m.email}{me ? <span className="ms-2 text-xs font-normal text-muted">({t("team.you")})</span> : null}</p>
                  <p className="text-xs text-muted">{t("team.joined", { date: formatDate(locale, m.joined_at) })}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={m.role === "admin" ? "primary" : "neutral"}>{t(m.role === "admin" ? "team.role_admin" : "team.role_member")}</Badge>
                  {isAdmin && !me ? (
                    <form action={setTeamRole}>{hidden}<input type="hidden" name="user_id" value={m.user_id} />
                      <input type="hidden" name="role" value={m.role === "admin" ? "member" : "admin"} />
                      <Button type="submit" size="sm" variant="ghost">{t(m.role === "admin" ? "team.make_member" : "team.make_admin")}</Button>
                    </form>
                  ) : null}
                  {isAdmin || me ? (
                    <form action={removeTeamMember}>{hidden}<input type="hidden" name="user_id" value={m.user_id} />
                      <Button type="submit" size="sm" variant="ghost">{me ? t("team.leave") : t("common.remove")}</Button>
                    </form>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {isAdmin ? (
        <Card className="space-y-3">
          <h2 className="font-bold">{t("team.pending", { count: open.length })}</h2>
          {open.length ? (
            <ul className="divide-y divide-line">
              {open.map((i) => {
                const expired = isPast(i.expires_at);
                return (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold" dir="ltr">{i.email}</p>
                      <p className="text-xs text-muted">
                        {t(i.role === "admin" ? "team.role_admin" : "team.role_member")} · {expired
                          ? t("team.expired")
                          : t("team.expires", { date: formatDate(locale, i.expires_at) })}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <form action={resendInvite}>{hidden}<input type="hidden" name="invite_id" value={i.id} />
                        <Button type="submit" size="sm" variant="secondary">{t("team.resend")}</Button></form>
                      <form action={revokeInvite}>{hidden}<input type="hidden" name="invite_id" value={i.id} />
                        <Button type="submit" size="sm" variant="ghost">{t("team.revoke")}</Button></form>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-muted">{t("team.no_pending")}</p>}
        </Card>
      ) : null}
    </Container>
  );
}
