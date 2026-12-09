import { requireCompany } from "@/lib/auth/guards";
import { serverClient } from "@/lib/supabase/server";
import { todayCairo } from "@/lib/data";
import { myOpportunityMatches } from "@/lib/viewer-matches";
import { pageI18n } from "@/lib/page";
import type { Opportunity } from "@/lib/types";
import { Container, EmptyState, PageHeader } from "@/components/ui/card";
import { OpportunityCard } from "@/components/opportunities/opportunity-card";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("saved.title") };
}

export default async function SavedPage() {
  const { locale, t } = await pageI18n();
  const viewer = await requireCompany(locale);
  const supabase = await serverClient();
  const today = await todayCairo();
  const { data } = await supabase.from("saved_opportunities").select("created_at, opportunity:opportunities(*)").eq("company_id", viewer.company.id);
  const list = ((data ?? []) as unknown as { opportunity: Opportunity | null }[]).map((r) => r.opportunity).filter((o): o is Opportunity => Boolean(o))
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const open = list.filter((o) => o.deadline >= today && o.status === "published");
  const past = list.filter((o) => !(o.deadline >= today && o.status === "published"));
  const fits = await myOpportunityMatches(viewer.company.id, list.map((o) => o.id));
  const fit = (id: string) => {
    const m = fits.get(id);
    const reason = m ? (locale === "en" ? m.ai_reason_en : m.ai_reason_ar) : null;
    return m?.ai_score && reason ? { score: m.ai_score, reason } : null;
  };
  return (
    <Container>
      <PageHeader title={t("saved.title")} description={t("saved.description")} />
      {open.length ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{open.map((o) => <OpportunityCard key={o.id} o={o} locale={locale} today={today} fit={fit(o.id)} />)}</div>
      ) : (
        <EmptyState title={t("saved.empty_title")} body={t("saved.empty_body")} />
      )}
      {past.length ? (
        <section className="mt-10 space-y-3">
          <h2 className="text-lg font-bold text-muted">{t("saved.closed")}</h2>
          <div className="grid gap-4 opacity-75 md:grid-cols-2 lg:grid-cols-3">{past.map((o) => <OpportunityCard key={o.id} o={o} locale={locale} today={today} />)}</div>
        </section>
      ) : null}
    </Container>
  );
}
