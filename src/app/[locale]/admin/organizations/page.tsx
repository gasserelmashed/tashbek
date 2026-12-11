import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { addOrganizationMember, createOrganization, removeOrganizationMember, setOrganizationPublishing } from "@/lib/actions/operator";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Badge, Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { AdminNav } from "@/components/admin/admin-nav";

type OrgRow = {
  id: string; name: string; website: string | null; can_publish: boolean;
  members: { user_id: string; profile: { email: string | null } | null }[];
  opportunities: { id: string; status: string }[];
};

const NOTICES = ["org_created", "org_updated", "member_added", "member_removed"];

export default async function AdminOrganizationsPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const notice = one((await searchParams).notice);
  const supabase = await serverClient();
  const { data } = await supabase.from("organizations")
    .select("id,name,website,can_publish,members:organization_members!organization_members_organization_id_fkey(user_id,profile:profiles!organization_members_user_id_fkey(email)),opportunities(id,status)")
    .order("name");
  const orgs = (data ?? []) as unknown as OrgRow[];
  const hidden = <input type="hidden" name="locale" value={locale} />;

  return (
    <Container className="space-y-6">
      <PageHeader title={t("admin.nav_organizations")} description={t("admin.orgs_description")} />
      <AdminNav locale={locale} current="organizations" />
      {notice ? <Alert tone={NOTICES.includes(notice) ? "success" : "danger"}>{t(`admin.org_notices.${notice as "org_created"}`)}</Alert> : null}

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
                    <span dir="ltr">{m.profile?.email ?? m.user_id}</span>
                    <form action={removeOrganizationMember}>
                      {hidden}<input type="hidden" name="organization_id" value={o.id} /><input type="hidden" name="user_id" value={m.user_id} />
                      <Button type="submit" size="sm" variant="ghost">{t("common.remove")}</Button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">{t("admin.org_no_members")}</p>}
          </div>
          <form action={addOrganizationMember} className="flex flex-wrap items-center gap-2">
            {hidden}<input type="hidden" name="organization_id" value={o.id} />
            <label className="grow"><span className="sr-only">{t("admin.org_member_email")}</span><Input name="email" type="email" dir="ltr" required placeholder={t("admin.org_member_email")} /></label>
            <Button type="submit" size="sm">{t("admin.org_add_member")}</Button>
          </form>
          <p className="text-xs text-muted">{t("admin.org_member_hint")}</p>
        </Card>
      )) : <EmptyState title={t("admin.org_none")} />}
    </Container>
  );
}
