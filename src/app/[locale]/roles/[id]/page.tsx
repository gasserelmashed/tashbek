import Link from "next/link";
import { notFound } from "next/navigation";
import { getSectors, sectorName } from "@/lib/data";
import { getOpenRole } from "@/lib/talent-data";
import { getViewer } from "@/lib/auth/session";
import { serverClient } from "@/lib/supabase/server";
import { applyToRole } from "@/lib/actions/talent";
import { fitScore, type TalentConnection, type TalentProfile } from "@/lib/talent";
import { formatDate } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Badge, Card, Container } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { ConnectionBadge, fitBadge, shareLabel, type T } from "@/components/talent/talent-ui";

type Props = { params: Promise<{ id: string }>; searchParams: SearchParams };

export async function generateMetadata({ params }: Props) {
  const r = await getOpenRole((await params).id);
  return r ? { title: `${r.title} · ${r.company?.name ?? ""}`, description: r.description.slice(0, 160) } : {};
}

const NOTICE_TONE: Record<string, "success" | "danger" | "warning"> = {
  sent: "success", accepted: "success", no_profile: "warning", hidden: "warning", role_missing: "danger", own_company: "warning",
  recently_declined: "warning", too_many: "warning", failed: "danger",
};

/** One role: what the startup needs, the share it offers, and the way to apply. */
export default async function RolePage({ params, searchParams }: Props) {
  const { locale, t } = await pageI18n();
  const tt = t as unknown as T;
  const [role, sectors, viewer, sp] = await Promise.all([getOpenRole((await params).id), getSectors(), getViewer(), searchParams]);
  if (!role) notFound();
  const isOwner = viewer?.company?.id === role.company_id;
  let me: TalentProfile | null = null;
  let mine: TalentConnection | null = null;
  if (viewer?.talent) {
    const supabase = await serverClient();
    const [{ data: p }, { data: c }] = await Promise.all([
      supabase.from("talent_profiles").select("*").eq("user_id", viewer.id).maybeSingle(),
      supabase.rpc("my_talent_connections"),
    ]);
    me = (p as TalentProfile | null) ?? null;
    mine = ((c ?? []) as TalentConnection[]).find((x) => x.role_id === role.id && x.status !== "withdrawn") ?? null;
  }
  const notice = one(sp.apply);
  const fit = me ? fitScore(me, { ...role, sectors: role.company?.sectors }) : null;
  const next = `/${locale}/roles/${role.id}`;

  let applyBox: React.ReactNode;
  if (!viewer) {
    applyBox = (
      <div className="space-y-3">
        <p className="text-sm">{t("talent.apply.anon")}</p>
        <div className="flex flex-wrap gap-3">
          <Link href={`/${locale}/signup?as=talent`} className={buttonVariants()}>{t("talent.apply.signup")}</Link>
          <Link href={`/${locale}/login?next=${encodeURIComponent(next)}`} className={buttonVariants({ variant: "secondary" })}>{t("talent.apply.login")}</Link>
        </div>
      </div>
    );
  } else if (isOwner) {
    applyBox = (
      <div className="space-y-3">
        <p className="text-sm">{t("talent.apply.own_role")}</p>
        <Link href={`/${locale}/settings/company/roles#people`} className={buttonVariants({ variant: "secondary" })}>{t("talent.apply.manage")}</Link>
      </div>
    );
  } else if (!viewer.talent || !me) {
    applyBox = (
      <div className="space-y-3">
        <p className="text-sm">{t("talent.apply.need_profile")}</p>
        <Link href={`/${locale}/talent/profile`} className={buttonVariants()}>{t("talent.apply.make_profile")}</Link>
      </div>
    );
  } else if (mine) {
    applyBox = (
      <div className="space-y-2">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          {t(mine.initiated_by === "talent" ? "talent.apply.already_applied" : "talent.apply.company_invited", { date: formatDate(locale, mine.created_at) })}
          <ConnectionBadge t={tt} status={mine.status} />
        </p>
        <Link href={`/${locale}/talent#connections`} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{t("talent.apply.see_mine")}</Link>
      </div>
    );
  } else if (me.hidden_at) {
    applyBox = <Alert tone="warning">{t("talent.home.hidden_body")}</Alert>;
  } else {
    applyBox = (
      <form action={applyToRole} className="space-y-4">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="role_id" value={role.id} />
        <Field id="message" label={t("talent.apply.message")} hint={t("talent.apply.message_hint")} optionalLabel={t("common.optional")}>
          {(a) => <Textarea {...a} name="message" maxLength={1000} rows={4} />}
        </Field>
        <p className="text-sm text-muted">{t("talent.apply.what_they_see")}</p>
        <Button type="submit">{t("talent.apply.submit")}</Button>
      </form>
    );
  }

  return (
    <Container className="max-w-3xl space-y-6">
      <nav aria-label={t("common.breadcrumb")} className="hidden text-sm">
        <Link href={`/${locale}/roles`} className="text-primary underline-offset-4 hover:underline">{t("talent.board.title")}</Link>
      </nav>
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">{role.title}</h1>
        {role.company ? (
          <p className="text-muted">
            <Link href={`/${locale}/companies/${role.company.slug}`} className="font-semibold text-ink hover:text-primary hover:underline">{role.company.name}</Link>
            {" · "}{role.company.one_liner}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Badge tone="accent">{shareLabel(tt, role)}</Badge>
          <Badge>{t(`talent.categories.${role.category}`)}</Badge>
          <Badge>{t(`talent.work_modes.${role.work_mode}`)}{role.city ? ` · ${role.city}` : ""}</Badge>
          {role.hours_per_week ? <Badge>{t("talent.hours_week", { n: role.hours_per_week })}</Badge> : null}
          {fit !== null ? fitBadge(tt, fit) : null}
        </div>
      </header>

      <Card className="space-y-4">
        <p className="whitespace-pre-line">{role.description}</p>
        {role.skills.length ? (
          <div className="space-y-1">
            <p className="text-sm font-semibold">{t("talent.role_fields.skills")}</p>
            <div className="flex flex-wrap gap-1.5">{role.skills.map((s) => <Badge key={s}>{s}</Badge>)}</div>
          </div>
        ) : null}
        {role.vesting_note ? (
          <div className="space-y-1">
            <p className="text-sm font-semibold">{t("talent.role_fields.vesting_note")}</p>
            <p className="whitespace-pre-line text-sm">{role.vesting_note}</p>
          </div>
        ) : null}
        {role.company?.sectors.length ? (
          <p className="text-sm text-muted">{t("talent.sectors_label")}: {role.company.sectors.map((s) => sectorName(sectors, s, locale)).join("، ")}</p>
        ) : null}
        <p className="text-xs text-muted">{t("talent.role_posted", { date: formatDate(locale, role.created_at) })}</p>
      </Card>

      <section id="apply" aria-labelledby="apply-title" className="scroll-mt-24 space-y-3">
        <h2 id="apply-title" className="text-xl font-bold">{t("talent.apply.title")}</h2>
        {notice && NOTICE_TONE[notice] ? <Alert tone={NOTICE_TONE[notice]}>{tt(`talent.apply.notice.${notice}`)}</Alert> : null}
        <Card>{applyBox}</Card>
        <p className="text-xs text-muted">{t("talent.legal_note")}</p>
      </section>
    </Container>
  );
}
