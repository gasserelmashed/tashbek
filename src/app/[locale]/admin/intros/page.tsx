import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { operatorMakeIntro, operatorRunRound } from "@/lib/actions/intros";
import { formatDate } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { actorName, type Actor } from "@/lib/social";
import { Alert, Card, Container, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { AdminNav } from "@/components/admin/admin-nav";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("admin.nav_intros") };
}

type Week = { week_start: string; intros: number; by_team: number; matched: number; both_answered: number; helped: number };
type Overview = { opted_in: number; eligible: number; by_kind: Record<string, number>; weeks: Week[] };
type Person = { user_id: string; kind: string; card: Actor; country: string | null };

/** Weekly Tashbek for the team: totals per week (never who answered what), run a round, and hand-made intros. */
export default async function AdminIntrosPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const sp = await searchParams;
  const supabase = await serverClient();
  const [{ data: ov }, { data: ppl }] = await Promise.all([supabase.rpc("operator_intro_overview"), supabase.rpc("operator_intro_people")]);
  const overview = (ov ?? { opted_in: 0, eligible: 0, by_kind: {}, weeks: [] }) as Overview;
  const people = (ppl ?? []) as Person[];
  const error = one(sp.error);
  const ran = one(sp.ran);
  const label = (p: Person) => `${actorName(p.card, t)} · ${t(`social.actor_kind.${p.kind as "company"}`)}${p.country ? ` · ${p.country}` : ""}`;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");

  return (
    <Container>
      <PageHeader title={t("admin.intros.title")} description={t("admin.intros.description")} />
      <AdminNav locale={locale} current="intros" />
      {error ? <Alert tone="danger" className="mb-4">{t(error as never)}</Alert> : null}
      {ran !== undefined ? <Alert tone="success" className="mb-4">{t("admin.intros.ran", { count: Number(ran) || 0 })}</Alert> : null}
      {one(sp.made) ? <Alert tone="success" className="mb-4">{t("admin.intros.made")}</Alert> : null}

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card className="p-4"><p className="text-sm text-muted">{t("admin.intros.opted_in")}</p><p className="text-2xl font-bold">{overview.opted_in}</p></Card>
        <Card className="p-4"><p className="text-sm text-muted">{t("admin.intros.eligible")}</p><p className="text-2xl font-bold">{overview.eligible}</p></Card>
        <Card className="p-4">
          <p className="text-sm text-muted">{t("admin.intros.by_kind")}</p>
          <p className="text-sm">{Object.entries(overview.by_kind).map(([k, n]) => `${t(`social.actor_kind.${k as "company"}`)}: ${n}`).join(" · ") || "–"}</p>
        </Card>
      </div>

      <section aria-labelledby="weeks" className="mb-8 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="weeks" className="text-base">{t("admin.intros.weeks")}</h2>
          <form action={operatorRunRound}>
            <input type="hidden" name="locale" value={locale} />
            <Button type="submit" size="sm" variant="secondary">{t("admin.intros.run_now")}</Button>
          </form>
        </div>
        <p className="text-sm text-muted">{t("admin.intros.privacy_note")}</p>
        {overview.weeks.length ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-start text-muted">
                <th className="py-2 text-start font-medium">{t("admin.intros.col_week")}</th>
                <th className="py-2 text-start font-medium">{t("admin.intros.col_intros")}</th>
                <th className="py-2 text-start font-medium">{t("admin.intros.col_matched")}</th>
                <th className="py-2 text-start font-medium">{t("admin.intros.col_helped")}</th>
              </tr>
            </thead>
            <tbody>
              {overview.weeks.map((w) => (
                <tr key={w.week_start} className="border-b border-line">
                  <td className="py-2" data-label={t("admin.intros.col_week")}>{formatDate(locale, w.week_start, { day: "numeric", month: "short" })}</td>
                  <td className="py-2" data-label={t("admin.intros.col_intros")}>{w.intros}{w.by_team ? ` (${t("admin.intros.by_team", { count: w.by_team })})` : ""}</td>
                  <td className="py-2" data-label={t("admin.intros.col_matched")}>{w.matched} · {pct(w.matched, w.intros)}</td>
                  <td className="py-2" data-label={t("admin.intros.col_helped")}>{w.helped}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm text-muted">{t("admin.intros.no_weeks")}</p>}
      </section>

      <section aria-labelledby="concierge" className="space-y-3">
        <h2 id="concierge" className="text-base">{t("admin.intros.concierge_title")}</h2>
        <p className="text-sm text-muted">{t("admin.intros.concierge_hint")}</p>
        {people.length >= 2 ? (
          <Card className="p-4">
            <form action={operatorMakeIntro} className="space-y-4">
              <input type="hidden" name="locale" value={locale} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="intro-a" label={t("admin.intros.person_a")} required>
                  {(a) => (
                    <Select {...a} name="a" defaultValue="">
                      <option value="" disabled>{t("common.choose")}</option>
                      {people.map((p) => <option key={p.user_id} value={p.user_id}>{label(p)}</option>)}
                    </Select>
                  )}
                </Field>
                <Field id="intro-b" label={t("admin.intros.person_b")} required>
                  {(a) => (
                    <Select {...a} name="b" defaultValue="">
                      <option value="" disabled>{t("common.choose")}</option>
                      {people.map((p) => <option key={p.user_id} value={p.user_id}>{label(p)}</option>)}
                    </Select>
                  )}
                </Field>
              </div>
              <Field id="intro-note" label={t("admin.intros.note")} hint={t("admin.intros.note_hint")}>
                {(a) => <Textarea {...a} name="note" maxLength={500} rows={3} />}
              </Field>
              <Button type="submit">{t("admin.intros.make")}</Button>
            </form>
          </Card>
        ) : <p className="text-sm text-muted">{t("admin.intros.too_few")}</p>}
      </section>
    </Container>
  );
}
