import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Badge, Card, Container, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/form";
import { AdminNav } from "@/components/admin/admin-nav";

type Row = {
  id: string; kind: string; rule_score: number | null; ai_score: number | null; passed_gate: boolean; state: string; feedback: string | null;
  is_competitor: boolean; ai_error: string | null; ai_reason_ar: string | null; ai_suggestion_ar: string | null; created_at: string; sent_at: string | null;
  company: { company_name: string } | null; other: { company_name: string } | null; opportunity: { title_ar: string } | null;
};

export default async function AdminMatchesPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const sp = await searchParams;
  const opportunity = one(sp.opportunity);
  const kind = one(sp.kind) === "company" ? "company" : "opportunity";
  const supabase = await serverClient();

  let q = supabase.from("matches")
    .select("id,kind,rule_score,ai_score,passed_gate,state,feedback,is_competitor,ai_error,ai_reason_ar,ai_suggestion_ar,created_at,sent_at, company:companies!matches_company_id_fkey(company_name), other:companies!matches_other_company_id_fkey(company_name), opportunity:opportunities(title_ar)")
    .eq("kind", kind).order("created_at", { ascending: false }).limit(300);
  if (opportunity && kind === "opportunity") q = q.eq("opportunity_id", opportunity);
  const [{ data, error }, { data: opps }, { data: all }] = await Promise.all([
    q,
    supabase.from("opportunities").select("id,title_ar").order("created_at", { ascending: false }),
    supabase.from("matches").select("ai_score,feedback").not("feedback", "is", null),
  ]);
  const rows = (data ?? []) as unknown as Row[];

  // Useful rate by score band: does the AI score predict founder feedback?
  const bands = [5, 4, 3, 2, 1].map((s) => {
    const f = (all ?? []).filter((m) => m.ai_score === s);
    const u = f.filter((m) => m.feedback === "useful").length;
    return { score: s, n: f.length, rate: f.length ? Math.round((100 * u) / f.length) : null };
  });

  return (
    <Container>
      <PageHeader title={t("admin.nav_matches")} description={t("admin.matches_description")} />
      <AdminNav locale={locale} current="matches" />
      <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_20rem]">
        <form method="get" className="flex flex-wrap items-end gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <div className="space-y-1">
            <Label htmlFor="m-kind">{t("admin.match_kind")}</Label>
            <Select id="m-kind" name="kind" defaultValue={kind}>
              <option value="opportunity">{t("matches.tab_opportunities")}</option>
              <option value="company">{t("matches.tab_companies")}</option>
            </Select>
          </div>
          <div className="min-w-60 flex-1 space-y-1">
            <Label htmlFor="m-opp">{t("admin.col_title")}</Label>
            <Select id="m-opp" name="opportunity" defaultValue={opportunity ?? ""}>
              <option value="">{t("common.all")}</option>
              {(opps ?? []).map((o) => <option key={o.id} value={o.id}>{o.title_ar}</option>)}
            </Select>
          </div>
          <Button type="submit">{t("opportunities.apply_filters")}</Button>
        </form>
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">{t("admin.useful_by_score")}</h2>
          <table className="w-full text-sm">
            <tbody>{bands.map((b) => (
              <tr key={b.score}><td>{"★".repeat(b.score)}</td><td className="text-end">{b.rate === null ? "—" : `${b.rate}%`}</td><td className="text-end text-muted">n={b.n}</td></tr>
            ))}</tbody>
          </table>
        </Card>
      </div>
      {error ? <p className="text-danger" dir="ltr">{error.message}</p> : null}
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-bg text-muted"><tr>
            <th className="px-3 py-2 text-start">{t("admin.col_company")}</th>
            <th className="px-3 text-start">{kind === "opportunity" ? t("admin.col_title") : t("admin.col_other_company")}</th>
            <th className="px-3 text-start">{t("admin.col_rule")}</th><th className="px-3 text-start">{t("admin.col_ai")}</th>
            <th className="px-3 text-start">{t("admin.col_gate")}</th><th className="px-3 text-start">{t("admin.col_state")}</th>
            <th className="px-3 text-start">{t("admin.col_feedback")}</th><th className="px-3 text-start">{t("admin.col_reason")}</th>
          </tr></thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} className="border-t border-line align-top">
                <td className="px-3 py-2">{m.company?.company_name ?? t("admin.deleted")}</td>
                <td className="px-3">{kind === "opportunity" ? m.opportunity?.title_ar ?? "—" : m.other?.company_name ?? t("admin.deleted")}</td>
                <td className="px-3">{m.rule_score === null ? "—" : Math.round(Number(m.rule_score))}</td>
                <td className="px-3">{m.ai_score ?? "—"}</td>
                <td className="px-3">{m.is_competitor ? <Badge tone="danger">{t("admin.competitor")}</Badge> : <Badge tone={m.passed_gate ? "success" : "neutral"}>{m.passed_gate ? t("admin.gate_pass") : t("admin.gate_fail")}</Badge>}</td>
                <td className="px-3"><span dir="ltr">{m.state}</span>{m.sent_at ? <div className="text-xs text-muted">{formatDate(locale, m.sent_at, { dateStyle: "short" })}</div> : null}</td>
                <td className="px-3">{m.feedback ? t(`matches.${m.feedback as "useful"}`) : "—"}</td>
                <td className="max-w-md px-3 text-xs">{m.ai_error ? <span className="text-danger" dir="ltr">{m.ai_error}</span> : m.ai_reason_ar ?? m.ai_suggestion_ar ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Container>
  );
}
