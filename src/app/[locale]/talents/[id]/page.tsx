import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { getSectors } from "@/lib/data";
import { ROLE_COLUMNS } from "@/lib/talent-data";
import { expressInterest } from "@/lib/actions/talent";
import { fitScore, type CompanyConnection, type EquityRole, type TalentCard } from "@/lib/talent";
import { formatDate } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Card, Container } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { ConnectionActions, ConnectionBadge, ContactLine, ProfileLinks, TalentFacts, fitBadge, shareLabel, type T } from "@/components/talent/talent-ui";

type Props = { params: Promise<{ id: string }>; searchParams: SearchParams };

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("talent.directory.title"), robots: { index: false } };
}

const NOTICE_TONE: Record<string, "success" | "danger" | "warning"> = {
  sent: "success", accepted: "success", no_company: "warning", talent_missing: "danger", role_missing: "danger",
  recently_declined: "warning", too_many: "warning", failed: "danger",
};

/** One person, as a startup owner sees them, with the way to tell them you're interested. */
export default async function TalentPage({ params, searchParams }: Props) {
  const { locale, t } = await pageI18n();
  const tt = t as unknown as T;
  const id = (await params).id;
  const viewer = await requireUser(locale, `/${locale}/talents/${id}`);
  if (!viewer.company && viewer.role !== "operator") redirect(`/${locale}/talents`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await serverClient();
  const [{ data: rows }, { data: roleRows }, { data: conRows }, sectors, sp] = await Promise.all([
    supabase.rpc("talent_directory"),
    viewer.company ? supabase.from("equity_roles").select(ROLE_COLUMNS).eq("company_id", viewer.company.id).eq("status", "open") : Promise.resolve({ data: [] }),
    viewer.company ? supabase.rpc("my_company_talent_connections") : Promise.resolve({ data: [] }),
    getSectors(),
    searchParams,
  ]);
  const person = ((rows ?? []) as TalentCard[]).find((p) => p.user_id === id);
  if (!person) notFound();
  const roles = (roleRows ?? []) as EquityRole[];
  const mine = ((conRows ?? []) as CompanyConnection[]).filter((c) => c.talent_id === id && c.status !== "withdrawn");
  const companySectors = viewer.company?.sectors ?? [];
  const best = roles.length ? Math.max(...roles.map((r) => fitScore(person, { ...r, sectors: companySectors }))) : null;
  const notice = one(sp.interest);
  const usedRoles = new Set(mine.map((c) => c.role_id ?? "none"));
  const freeRoles = roles.filter((r) => !usedRoles.has(r.id));
  const canInvite = Boolean(viewer.company) && (freeRoles.length > 0 || !usedRoles.has("none"));

  return (
    <Container className="max-w-3xl space-y-6">
      <nav aria-label={t("common.breadcrumb")} className="hidden text-sm">
        <Link href={`/${locale}/talents`} className="text-primary underline-offset-4 hover:underline">{t("talent.directory.title")}</Link>
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <h1 className="text-2xl font-bold">{person.display_name}</h1>
        {best !== null ? fitBadge(tt, best) : null}
      </header>
      <Card className="space-y-4">
        <TalentFacts locale={locale} t={tt} person={person} sectors={sectors} />
        {person.bio ? <p className="whitespace-pre-line">{person.bio}</p> : null}
        <ProfileLinks t={tt} person={person} />
        <p className="text-xs text-muted">{t("talent.directory.joined", { date: formatDate(locale, person.created_at) })}</p>
      </Card>

      {mine.length ? (
        <section aria-labelledby="with-you" className="space-y-3">
          <h2 id="with-you" className="text-xl font-bold">{t("talent.directory.with_you")}</h2>
          {mine.map((c) => (
            <Card key={c.id} className="space-y-2">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">{c.role_title ?? t("talent.directory.no_specific_role")}</span>
                <ConnectionBadge t={tt} status={c.status} />
                <span className="text-muted">{t(c.initiated_by === "company" ? "talent.directory.you_reached_out" : "talent.directory.they_applied", { date: formatDate(locale, c.created_at) })}</span>
              </p>
              {c.message ? <p className="whitespace-pre-line rounded-lg bg-bg p-3 text-sm">{c.message}</p> : null}
              <ContactLine t={tt} email={c.contact_email} phone={c.phone} />
              <ConnectionActions locale={locale} t={tt} id={c.id} side="company" mine={c.initiated_by === "company"} status={c.status} />
            </Card>
          ))}
        </section>
      ) : null}

      {viewer.company ? (
        <section id="interest" aria-labelledby="interest-title" className="scroll-mt-24 space-y-3">
          <h2 id="interest-title" className="text-xl font-bold">{t("talent.interest.title")}</h2>
          {notice && NOTICE_TONE[notice] ? <Alert tone={NOTICE_TONE[notice]}>{tt(`talent.interest.notice.${notice}`)}</Alert> : null}
          {canInvite ? (
            <Card>
              <form action={expressInterest} className="space-y-4">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="talent_id" value={person.user_id} />
                <Field id="role_id" label={t("talent.interest.role")} optionalLabel={t("common.optional")}>
                  {(a) => (
                    <Select {...a} name="role_id" defaultValue={freeRoles[0]?.id ?? ""}>
                      {usedRoles.has("none") ? null : <option value="">{t("talent.interest.no_role")}</option>}
                      {freeRoles.map((r) => <option key={r.id} value={r.id}>{r.title} ({shareLabel(tt, r)})</option>)}
                    </Select>
                  )}
                </Field>
                <Field id="message" label={t("talent.interest.message")} hint={t("talent.interest.message_hint")} optionalLabel={t("common.optional")}>
                  {(a) => <Textarea {...a} name="message" maxLength={1000} rows={4} />}
                </Field>
                <p className="text-sm text-muted">{t("talent.interest.what_they_see")}</p>
                <Button type="submit">{t("talent.interest.submit")}</Button>
              </form>
            </Card>
          ) : (
            <p className="text-sm text-muted">{t("talent.interest.all_sent")}</p>
          )}
        </section>
      ) : null}
      <p className="text-xs text-muted">{t("talent.legal_note")}</p>
    </Container>
  );
}
