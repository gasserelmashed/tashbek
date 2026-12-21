import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { markNotificationsRead } from "@/lib/actions/founder";
import { formatDate } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { Card, Container, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";


const KINDS = ["company_match", "deadline_reminder", "opportunity_match", "social_post", "social_follow", "social_collab", "social_comment", "social_message_request", "intro_new", "intro_match", "intro_message"] as const;
type KnownKind = (typeof KINDS)[number];
const KNOWN_KINDS = new Set<string>(KINDS);
export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("notifications.title") };
}

type Row = { id: string; kind: string; title_ar: string; body_ar: string; title_en: string | null; body_en: string | null; link: string | null; read_at: string | null; created_at: string };

export default async function NotificationsPage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireUser(locale);
  const supabase = await serverClient();
  const { data } = await supabase.from("notifications").select("*").eq("user_id", viewer.id).order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as Row[];
  const unread = rows.filter((r) => !r.read_at).length;
  return (
    <Container className="max-w-3xl">
      <PageHeader
        title={t("notifications.title")}
        description={unread ? t("notifications.unread_count", { count: unread }) : t("notifications.all_read")}
        actions={unread ? (
          <form action={markNotificationsRead}>
            <input type="hidden" name="locale" value={locale} />
            <Button type="submit" variant="secondary" size="sm">{t("notifications.mark_all_read")}</Button>
          </form>
        ) : null}
      />
      {rows.length ? (
        <ul className="app-bleed space-y-2">
          {rows.map((n) => {
            const title = locale === "en" ? n.title_en || n.title_ar : n.title_ar;
            const body = locale === "en" ? n.body_en || n.body_ar : n.body_ar;
            return (
              <li key={n.id}>
                <Card className={cn("flex items-start justify-between gap-3", !n.read_at && "border-primary/40 bg-primary-soft/40")}>
                  <div className="space-y-1">
                    <p className="text-xs text-muted">{t(`notifications.kind.${KNOWN_KINDS.has(n.kind) ? (n.kind as KnownKind) : "opportunity_match"}`)} · {formatDate(locale, n.created_at)}</p>
                    <p className="font-semibold">{n.link ? <Link href={`/${locale}${n.link}`} className="hover:underline">{title}</Link> : title}</p>
                    {body ? <p className="text-sm">{body}</p> : null}
                  </div>
                  {!n.read_at ? (
                    <form action={markNotificationsRead}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={n.id} />
                      <Button type="submit" variant="ghost" size="sm">{t("notifications.mark_read")}<span className="sr-only">: {title}</span></Button>
                    </form>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title={t("notifications.empty_title")} body={t("notifications.empty_body")} />
      )}
    </Container>
  );
}
