import Link from "next/link";
import { requireOperator } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { operatorModerate, operatorVerifyCompany } from "@/lib/actions/social";
import { formatDate, href } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { actorName, type Actor } from "@/lib/social";
import { Alert, Badge, Card, Container, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { AdminNav } from "@/components/admin/admin-nav";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("admin.nav_social") };
}

type HeldRow = { post_id: string; kind: string; body: string; sectors: string[]; actor: Actor; created_at: string };
type ReportRow = { post_id: string | null; comment_id: string | null; reports: number; reasons: string[]; notes: string[]; body: string; actor: Actor; hidden: boolean; first_reported_at: string };
type CompanyRow = { id: string; company_name: string; slug: string; created_at: string };

/** The network's moderation: reported posts and comments, and the verified mark on startups. */
export default async function AdminSocialPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  await requireOperator(locale);
  const sp = await searchParams;
  const supabase = await serverClient();
  const [{ data: reports }, { data: queue }, { data: companies }, { data: verified }, { count: postCount }, { count: weekCount }, { count: convCount }] = await Promise.all([
    supabase.rpc("operator_social_reports"),
    supabase.rpc("operator_review_queue"),
    supabase.from("companies").select("id,company_name,slug,created_at").eq("is_public", true).eq("status", "active").order("created_at", { ascending: false }).limit(300),
    supabase.from("company_verifications").select("company_id"),
    supabase.from("posts").select("id", { count: "exact", head: true }),
    supabase.from("posts").select("id", { count: "exact", head: true }).gte("created_at", daysAgoIso(7)),
    supabase.from("conversations").select("id", { count: "exact", head: true }),
  ]);
  const rows = (reports ?? []) as ReportRow[];
  const held = (queue ?? []) as HeldRow[];
  const verifiedIds = new Set(((verified ?? []) as { company_id: string }[]).map((v) => v.company_id));
  const list = (companies ?? []) as CompanyRow[];
  const done = one(sp.done) || one(sp.verified);

  return (
    <Container>
      <PageHeader title={t("admin.social.title")} description={t("admin.social.description")} />
      <AdminNav locale={locale} current="social" />
      {done ? <Alert tone="success" className="mb-4">{t("admin.social.saved")}</Alert> : null}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card className="p-4"><p className="text-sm text-muted">{t("admin.social.posts_total")}</p><p className="text-2xl font-bold">{postCount ?? 0}</p></Card>
        <Card className="p-4"><p className="text-sm text-muted">{t("admin.social.posts_week")}</p><p className="text-2xl font-bold">{weekCount ?? 0}</p></Card>
        <Card className="p-4"><p className="text-sm text-muted">{t("admin.social.conversations")}</p><p className="text-2xl font-bold">{convCount ?? 0}</p></Card>
      </div>

      <section aria-labelledby="review" className="mb-8 space-y-3">
        <h2 id="review" className="text-base">{t("admin.social.review_title", { count: held.length })}</h2>
        <p className="text-sm text-muted">{t("admin.social.review_hint")}</p>
        {held.length ? held.map((h) => (
          <Card key={h.post_id} className="space-y-2">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">{actorName(h.actor, t)}</span>
              <Badge>{t(`social.actor_kind.${h.actor.kind}`)}</Badge>
              <Badge>{t(`social.kind.${h.kind as "update"}`)}</Badge>
              <span className="text-muted">{formatDate(locale, h.created_at)}</span>
            </p>
            <p className="whitespace-pre-line rounded-lg bg-bg p-3 text-sm">{h.body}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={href(locale, `/posts/${h.post_id}`)} className="text-sm font-semibold text-primary hover:underline">{t("admin.social.open_post")}</Link>
              <form action={operatorModerate} className="ms-auto">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="kind" value="post" />
                <input type="hidden" name="id" value={h.post_id} />
                <input type="hidden" name="hidden" value="0" />
                <Button type="submit" size="sm">{t("admin.social.show")}</Button>
              </form>
              <form action={operatorModerate}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="kind" value="post" />
                <input type="hidden" name="id" value={h.post_id} />
                <input type="hidden" name="hidden" value="1" />
                <input type="hidden" name="reason" value="rejected_in_review" />
                <Button type="submit" size="sm" variant="secondary">{t("admin.social.keep_hidden")}</Button>
              </form>
            </div>
          </Card>
        )) : <p className="text-sm text-muted">{t("admin.social.review_empty")}</p>}
      </section>

      <section aria-labelledby="reports" className="mb-8 space-y-3">
        <h2 id="reports" className="text-xl font-bold">{t("admin.social.reports", { count: rows.length })}</h2>
        {rows.length ? rows.map((r) => {
          const kind = r.post_id ? "post" : "comment";
          const id = (r.post_id ?? r.comment_id)!;
          return (
            <Card key={`${kind}:${id}`} className="space-y-2">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-bold">{actorName(r.actor, t)}</span>
                <Badge>{t(`admin.social.kind_${kind}`)}</Badge>
                <Badge tone="danger">{t("admin.social.report_count", { count: r.reports })}</Badge>
                {r.hidden ? <Badge tone="warning">{t("admin.social.hidden")}</Badge> : null}
                <span className="text-muted">{r.reasons.map((x) => t(`social.report_reason.${x as "spam"}`)).join("، ")} · {formatDate(locale, r.first_reported_at)}</span>
              </p>
              <p className="whitespace-pre-line rounded-lg bg-bg p-3 text-sm">{r.body}</p>
              {r.notes.length ? <ul className="list-disc ps-5 text-sm text-muted">{r.notes.map((n, i) => <li key={i}>{n}</li>)}</ul> : null}
              <div className="flex flex-wrap items-end gap-2">
                {r.post_id ? <Link href={href(locale, `/posts/${r.post_id}`)} className="text-sm font-semibold text-primary hover:underline">{t("admin.social.open_post")}</Link> : null}
                <form action={operatorModerate} className="ms-auto flex flex-wrap items-end gap-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="kind" value={kind} />
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="hidden" value={r.hidden ? "0" : "1"} />
                  {!r.hidden ? <label className="text-sm"><span className="sr-only">{t("admin.social.reason")}</span><Input name="reason" maxLength={500} placeholder={t("admin.social.reason")} className="min-h-9 w-56" /></label> : null}
                  <Button type="submit" size="sm" variant={r.hidden ? "secondary" : "danger"}>{r.hidden ? t("admin.social.show") : t("admin.social.hide")}</Button>
                </form>
                {r.hidden ? (
                  <form action={operatorModerate}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="kind" value={kind} />
                    <input type="hidden" name="id" value={id} />
                    <input type="hidden" name="hidden" value="1" />
                    <Button type="submit" size="sm" variant="secondary">{t("admin.social.keep_hidden")}</Button>
                  </form>
                ) : null}
              </div>
            </Card>
          );
        }) : <p className="text-sm text-muted">{t("admin.social.no_reports")}</p>}
      </section>

      <section aria-labelledby="verify" className="space-y-3">
        <h2 id="verify" className="text-xl font-bold">{t("admin.social.verify_title")}</h2>
        <p className="text-sm text-muted">{t("admin.social.verify_body")}</p>
        <Card className="p-0">
          <ul className="divide-y divide-line">
            {list.map((c) => {
              const on = verifiedIds.has(c.id);
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <Link href={href(locale, `/companies/${encodeURIComponent(c.slug)}`)} className="font-semibold hover:underline">{c.company_name}</Link>
                  <form action={operatorVerifyCompany} className="flex items-center gap-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="company_id" value={c.id} />
                    <input type="hidden" name="verified" value={on ? "0" : "1"} />
                    {on ? <Badge tone="success">{t("admin.social.verified")}</Badge> : null}
                    <Button type="submit" size="sm" variant={on ? "ghost" : "secondary"}>{on ? t("admin.social.unverify") : t("admin.social.verify")}</Button>
                  </form>
                </li>
              );
            })}
          </ul>
        </Card>
      </section>
    </Container>
  );
}

function daysAgoIso(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}
