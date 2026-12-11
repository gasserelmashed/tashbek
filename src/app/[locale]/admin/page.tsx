import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { aiConfigured, aiRoute, AI_MODEL, AI_RPD, AI_RPM } from "@/lib/matching/ai";
import { emailConfigured, emailProvider } from "@/lib/email/send";
import { formatDate } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { Badge, Card, Container, PageHeader } from "@/components/ui/card";
import { AdminNav } from "@/components/admin/admin-nav";

const isoDaysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("admin.title") };
}

export default async function AdminPage() {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const supabase = await serverClient();
  const weekAgo = isoDaysAgo(7);
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

  const [companies, matchable, published, sentWeek, useful, notUseful, failedJobs, queued, { data: emails }, { data: jobs }] = await Promise.all([
    count(supabase.from("companies").select("id", { count: "exact", head: true })),
    count(supabase.from("companies").select("id", { count: "exact", head: true }).gte("completeness", 60).eq("status", "active")),
    count(supabase.from("opportunities").select("id", { count: "exact", head: true }).eq("status", "published")),
    count(supabase.from("matches").select("id", { count: "exact", head: true }).not("sent_at", "is", null).gte("sent_at", weekAgo)),
    count(supabase.from("matches").select("id", { count: "exact", head: true }).eq("feedback", "useful")),
    count(supabase.from("matches").select("id", { count: "exact", head: true }).eq("feedback", "not_useful")),
    count(supabase.from("job_queue").select("id", { count: "exact", head: true }).eq("status", "failed")),
    count(supabase.from("job_queue").select("id", { count: "exact", head: true }).eq("status", "queued")),
    supabase.from("email_log").select("id,template,subject,status,error,sent_at,to_email").order("sent_at", { ascending: false }).limit(200),
    supabase.from("job_queue").select("id,kind,status,attempts,last_error,created_at").order("created_at", { ascending: false }).limit(15),
  ]);

  const emailRows = emails ?? [];
  const delivered = emailRows.filter((e) => ["sent", "delivered", "opened", "bounced", "complained"].includes(e.status)).length;
  const bounced = emailRows.filter((e) => e.status === "bounced").length;
  const bounceRate = delivered ? Math.round((100 * bounced) / delivered) : 0;
  const usefulRate = useful + notUseful ? Math.round((100 * useful) / (useful + notUseful)) : null;

  const stats = [
    [t("admin.stat_companies"), companies], [t("admin.stat_matchable"), matchable], [t("admin.stat_published"), published],
    [t("admin.stat_sent_week"), sentWeek], [t("admin.stat_useful_rate"), usefulRate === null ? "—" : `${usefulRate}%`], [t("admin.stat_bounce"), `${bounceRate}%`],
  ] as const;

  const config = [
    { label: t("admin.config_ai", { model: AI_MODEL }), ok: aiConfigured(), hint: { gemini: `GEMINI_API_KEY (${AI_RPM || "∞"}/min, ${AI_RPD || "∞"}/day)`, anthropic: "ANTHROPIC_API_KEY", gateway: "Vercel AI Gateway" }[aiRoute()] },
    { label: t("admin.config_email"), ok: emailConfigured(), hint: emailProvider() === "gmail" ? "Gmail (GMAIL_USER, GMAIL_APP_PASSWORD)" : "RESEND_API_KEY, EMAIL_FROM" },
    { label: t("admin.config_cron"), ok: Boolean(process.env.CRON_SECRET), hint: "CRON_SECRET" },
    { label: t("admin.config_unsubscribe"), ok: Boolean(process.env.UNSUBSCRIBE_TOKEN_SECRET), hint: "UNSUBSCRIBE_TOKEN_SECRET" },
    { label: t("admin.config_analytics"), ok: Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY), hint: "NEXT_PUBLIC_POSTHOG_KEY" },
  ];

  return (
    <Container>
      <PageHeader title={t("admin.title")} />
      <AdminNav locale={locale} current="home" />
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, value]) => (
          <Card key={label} className="p-4"><p className="text-xs text-muted">{label}</p><p className="text-2xl font-bold">{value}</p></Card>
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="font-bold">{t("admin.config_title")}</h2>
          <ul className="space-y-2 text-sm">
            {config.map((c) => (
              <li key={c.hint} className="flex items-center justify-between gap-2">
                <span>{c.label} <code className="text-xs text-muted" dir="ltr">{c.hint}</code></span>
                <Badge tone={c.ok ? "success" : "danger"}>{c.ok ? t("admin.configured") : t("admin.missing")}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="space-y-2">
          <h2 className="font-bold">{t("admin.jobs_title")} <span className="text-sm font-normal text-muted">({t("admin.jobs_counts", { queued, failed: failedJobs })})</span></h2>
          <ul className="divide-y divide-line text-sm">
            {(jobs ?? []).map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <span dir="ltr">{j.kind}</span>
                <span className="flex items-center gap-2">
                  {j.last_error ? <span className="max-w-56 truncate text-xs text-danger" title={j.last_error} dir="ltr">{j.last_error}</span> : null}
                  <Badge tone={j.status === "done" ? "success" : j.status === "failed" ? "danger" : "neutral"}>{j.status}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card className="mt-6 overflow-x-auto">
        <h2 className="mb-3 font-bold">{t("admin.email_log")}</h2>
        <table className="w-full text-sm">
          <thead><tr className="text-start text-muted">
            <th className="py-2 text-start">{t("admin.col_date")}</th><th className="text-start">{t("admin.col_template")}</th>
            <th className="text-start">{t("admin.col_subject")}</th><th className="text-start">{t("admin.col_status")}</th>
          </tr></thead>
          <tbody>
            {emailRows.slice(0, 30).map((e) => (
              <tr key={e.id} className="border-t border-line">
                <td className="py-2">{formatDate(locale, e.sent_at, { dateStyle: "short", timeStyle: "short" })}</td>
                <td dir="ltr" className="text-start">{e.template}</td>
                <td className="max-w-72 truncate">{e.subject}</td>
                <td><Badge tone={e.status === "sent" || e.status === "delivered" || e.status === "opened" ? "success" : e.status === "failed" || e.status === "bounced" ? "danger" : "neutral"} title={e.error ?? undefined}>{e.status}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Container>
  );
}
