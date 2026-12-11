import Link from "next/link";
import { Building2 } from "lucide-react";
import { AuthShell, PanelPoints } from "@/components/auth/auth-shell";
import { InviteSignupForm } from "@/components/auth/auth-forms";
import { Alert } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { acceptInvite, invitePreview, signOutForInvite } from "@/lib/actions/onboarding";
import { getViewer } from "@/lib/auth/session";
import { formatDate } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("invite.meta_title"), robots: { index: false } };
}

const ERRORS = ["wrong_account", "expired", "used", "failed"] as const;

/** Where an invitation link lands: join in one click, create an account, or sign in first. */
export default async function InvitePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const { token } = await params;
  const rawError = one((await searchParams).error);
  const error = ERRORS.find((e) => e === rawError);
  const [invite, viewer] = await Promise.all([invitePreview(token), getViewer()]);
  const self = `/${locale}/invite/${token}`;
  const hidden = <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="token" value={token} /></>;

  const panel = (
    <PanelPoints eyebrow={t("invite.panel_eyebrow")} title={t("invite.panel_title")}
      points={[t("invite.panel_point_1"), t("invite.panel_point_2"), t("invite.panel_point_3")]} />
  );
  const shell = (title: string, description: string | undefined, body: React.ReactNode) => (
    <AuthShell brandName={t("brand.name")} secureNote={t("auth2.secure_note")} title={title} description={description} panel={panel}>
      {error ? <Alert tone="danger" className="mb-5">{t(`invite.errors.${error}`)}</Alert> : null}
      {body}
    </AuthShell>
  );

  if (!invite) {
    return shell(t("invite.invalid_title"), t("invite.invalid_body"),
      <Link href={`/${locale}/accelerators`} className={buttonVariants({ variant: "secondary", className: "w-full" })}>{t("invite.apply_instead")}</Link>);
  }
  if (invite.state === "accepted") {
    const mine = viewer && viewer.organizations.some((o) => o.id === invite.organization_id);
    return shell(t("invite.accepted_title", { org: invite.organization_name }), mine ? t("invite.accepted_body_mine") : t("invite.accepted_body"),
      <Link href={mine ? `/${locale}/org?org=${invite.organization_id}` : `/${locale}/login?next=${encodeURIComponent(`/${locale}/org`)}`}
        className={buttonVariants({ size: "lg", className: "w-full" })}>{mine ? t("invite.open_dashboard") : t("auth.sign_in")}</Link>);
  }
  if (invite.state !== "valid") {
    return shell(t(invite.state === "expired" ? "invite.expired_title" : "invite.revoked_title"), t("invite.ask_again", { org: invite.organization_name }), null);
  }

  const title = t("invite.title", { org: invite.organization_name });
  const description = t(invite.role === "admin" ? "invite.description_admin" : "invite.description_member", {
    date: formatDate(locale, invite.expires_at),
  });
  const card = (
    <div className="mb-5 flex items-center gap-3 rounded-xl border border-line bg-bg p-4">
      <span className="grid size-11 place-items-center rounded-full bg-primary-soft text-primary" aria-hidden="true"><Building2 className="size-5" /></span>
      <div className="min-w-0">
        <p className="font-bold">{invite.organization_name}</p>
        <p className="truncate text-sm text-muted" dir="ltr">{invite.email}</p>
      </div>
    </div>
  );

  // Signed in with the invited email: one click.
  if (viewer && viewer.email?.toLowerCase() === invite.email) {
    return shell(title, description, <>
      {card}
      <form action={acceptInvite}>{hidden}<Button type="submit" size="lg" className="w-full">{t("invite.join", { org: invite.organization_name })}</Button></form>
    </>);
  }
  // Signed in as someone else.
  if (viewer) {
    return shell(title, description, <>
      {card}
      <Alert tone="warning" className="mb-4">{t("invite.other_account", { current: viewer.email ?? "", invited: invite.email })}</Alert>
      <form action={signOutForInvite}>{hidden}<Button type="submit" size="lg" variant="secondary" className="w-full">{t("invite.switch_account")}</Button></form>
    </>);
  }
  // Has an account: sign in and come back here.
  if (invite.has_account) {
    return shell(title, description, <>
      {card}
      <p className="mb-4 text-sm text-muted">{t("invite.sign_in_hint")}</p>
      <Link href={`/${locale}/login?next=${encodeURIComponent(self)}`} className={buttonVariants({ size: "lg", className: "w-full" })}>{t("invite.sign_in_to_join")}</Link>
    </>);
  }
  // New to Tashbek: choose a password and land inside the accelerator.
  return shell(title, description, <>
    {card}
    <InviteSignupForm token={token} email={invite.email} />
  </>);
}
