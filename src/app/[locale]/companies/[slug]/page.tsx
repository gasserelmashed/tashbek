import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicCompany, getSectors, sectorName } from "@/lib/data";
import { getViewer } from "@/lib/auth/session";
import { countryName } from "@/lib/i18n";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Badge, Card, Container } from "@/components/ui/card";
import { InvestorAccessBox } from "@/components/investor/access-box";
import { CompanyLogo } from "@/components/companies/company-card";
import { ContactReveal } from "@/components/companies/contact-reveal";
import { InvestorPanel } from "@/components/company/investor-panel";
import { serverClient } from "@/lib/supabase/server";
import type { InvestorProfile } from "@/lib/investor";
import type { AccessStatus } from "@/lib/investor-account";
import { href } from "@/lib/i18n";
import { getFeed, getStats } from "@/lib/social-data";
import { PostCard } from "@/components/social/post-card";
import { FollowButton } from "@/components/social/interactive";
import { StartConversation } from "@/components/social/messages";
import { VerifiedMark } from "@/components/social/avatar";

type Props = { params: Promise<{ slug: string }>; searchParams?: SearchParams };

export async function generateMetadata({ params }: Props) {
  const c = await getPublicCompany(decodeURIComponent((await params).slug));
  return c ? { title: c.company_name, description: c.one_liner } : {};
}

export default async function CompanyPage({ params, searchParams }: Props) {
  const { locale, t } = await pageI18n();
  const [c, sectors, viewer] = await Promise.all([getPublicCompany(decodeURIComponent((await params).slug)), getSectors(), getViewer()]);
  if (!c) notFound();
  // Investor data is private: the company's owner, the platform team, and verified investors the
  // company let in (one by one, or all at once if it switched sharing on). RLS enforces this too.
  const isOwner = viewer?.company?.id === c.id;
  const isOperator = viewer?.role === "operator";
  const asInvestor = Boolean(viewer?.investor) && !isOwner && !isOperator;
  const supabase = viewer ? await serverClient() : null;
  let investor: InvestorProfile | null = null;
  type AccessRow = { status: AccessStatus; created_at: string; decided_at: string | null };
  type SummaryRow = { revenue_status: string | null; funding_raised: string | null; currently_raising: boolean | null };
  let request: AccessRow | null = null;
  let summary: SummaryRow | null = null;
  if (supabase && (isOwner || isOperator || asInvestor)) {
    const [{ data: row }, req, sum] = await Promise.all([
      supabase.from("company_investor_profiles").select("*").eq("company_id", c.id).maybeSingle(),
      asInvestor
        ? supabase.from("investor_access_requests").select("status,created_at,decided_at").eq("company_id", c.id).eq("investor_id", viewer!.id).maybeSingle()
        : Promise.resolve({ data: null }),
      asInvestor ? supabase.rpc("investor_company_summary", { p_company: c.id }) : Promise.resolve({ data: null }),
    ]);
    investor = (row as InvestorProfile | null) ?? null;
    request = (req.data as AccessRow | null) ?? null;
    summary = ((sum.data as SummaryRow[] | null) ?? [])[0] ?? null;
  }
  // For an investor, a returned summary row means the database let them in.
  const investorCanView = asInvestor && summary !== null;
  const canSeeInvestorData = isOwner || isOperator || investorCanView;
  const notice = one(((await searchParams) ?? {}).access);
  const [posts, stats] = await Promise.all([getFeed({ company: c.id, limit: 20 }), getStats("company", c.id)]);
  const verified = posts[0]?.actor.verified ?? (await supabaseVerified(c.id));
  const companyPath = href(locale, `/companies/${encodeURIComponent(c.slug)}`);
  const loginHref = `${href(locale, "/login")}?next=${encodeURIComponent(companyPath)}`;
  const facts: [string, string][] = [
    [t("company.fields.stage"), t(`enums.stage.${c.stage}`)],
    [t("company.fields.sectors"), c.sectors.map((s) => sectorName(sectors, s, locale)).join("، ")],
    [t("company.fields.business_model"), c.business_model.map((m) => t(`enums.business_model.${m}`)).join("، ")],
    [t("company.fields.team_size"), t(`enums.team_size.${c.team_size}`)],
    [t("company.fields.founded_year"), c.founded_year ? String(c.founded_year) : "—"],
    [t("company.fields.target_markets"), c.target_markets.map((m) => countryName(locale, m)).join("، ")],
    [t("company.fields.languages"), c.languages.map((l) => t(`enums.language.${l}`)).join("، ")],
  ];
  return (
    <Container className="max-w-4xl space-y-6">
      <nav aria-label={t("common.breadcrumb")} className="hidden text-sm">
        <Link href={`/${locale}/companies`} className="text-primary hover:underline">{t("companies.title")}</Link>
      </nav>
      <header className="flex flex-wrap items-center gap-4">
        <CompanyLogo name={c.company_name} url={c.logo_url} size={72} />
        <div className="space-y-1">
          <h1 className="flex items-center gap-1.5 text-2xl font-bold sm:text-2xl">{c.company_name}{verified ? <VerifiedMark label={t("social.verified.company")} /> : null}</h1>
          <p className="text-muted">{[c.city, countryName(locale, c.country)].filter(Boolean).join("، ")}</p>
          {c.website ? <a href={c.website} target="_blank" rel="noopener noreferrer nofollow" className="text-sm text-primary underline" dir="ltr">{c.website.replace(/^https?:\/\//, "")}</a> : null}
        </div>
      </header>
      <p className="text-lg">{c.one_liner}</p>
      <div className="flex flex-wrap items-center gap-2">
        {!isOwner ? (
          <>
            <FollowButton kind="company" id={c.id} following={stats.following} signedIn={Boolean(viewer)} loginHref={loginHref} size="md" />
            <StartConversation locale={locale} kind="company" id={c.id} name={c.company_name} signedIn={Boolean(viewer)} loginHref={loginHref} />
          </>
        ) : (
          <Link href={href(locale, "/feed")} className="text-sm font-semibold text-primary hover:underline">{t("social.post_as_company")}</Link>
        )}
        <span className="text-sm text-muted">{t("social.profile_stats", { followers: stats.followers, posts: stats.posts })}</span>
      </div>
      <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
        <div className="space-y-4">
          <Card>
            <h2 className="font-bold">{t("company.fields.customer_description")}</h2>
            <p className="mt-2">{c.customer_description}</p>
          </Card>
          <Card>
            <h2 className="font-bold">{t("company.fields.needs")}</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">{c.needs.map((n) => <Badge key={n} tone="accent">{t(`enums.need.${n}`)}</Badge>)}</div>
          </Card>
          {c.what_we_offer ? (
            <Card>
              <h2 className="font-bold">{t("company.fields.what_we_offer")}</h2>
              <p className="mt-2">{c.what_we_offer}</p>
            </Card>
          ) : null}
        </div>
        <aside className="space-y-4">
          <Card className="text-sm">
            <dl className="space-y-2">
              {facts.map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
            </dl>
          </Card>
          <Card className="space-y-2 text-sm">
            <h2 className="font-bold">{t("companies.contact")}</h2>
            <p>{c.founder_name} · {c.founder_role}</p>
            {viewer ? <ContactReveal slug={c.slug} /> : (
              <p className="text-muted">{t.rich("companies.sign_in_to_contact", { link: (x) => <Link className="font-semibold text-primary underline" href={`/${locale}/login?next=/${locale}/companies/${c.slug}`}>{x}</Link> })}</p>
            )}
          </Card>
        </aside>
      </div>
      {asInvestor && viewer?.investor ? (
        <InvestorAccessBox locale={locale} t={t as unknown as Parameters<typeof InvestorAccessBox>[0]["t"]} companyId={c.id} slug={c.slug}
          investorStatus={viewer.investor.status} request={request} canView={investorCanView} shared={investorCanView && request?.status !== "approved"} notice={notice} hasData={investor !== null} />
      ) : null}
      {investorCanView && summary ? (
        <Card className="text-sm">
          <dl className="grid gap-3 sm:grid-cols-3">
            {summary.revenue_status ? <div><dt className="text-muted">{t("investorAccount.summary.revenue")}</dt><dd className="font-semibold">{t(`enums.revenue_band.${summary.revenue_status as "none"}`)}</dd></div> : null}
            {summary.funding_raised ? <div><dt className="text-muted">{t("investorAccount.summary.funding")}</dt><dd className="font-semibold">{t(`enums.funding_band.${summary.funding_raised as "none"}`)}</dd></div> : null}
            <div><dt className="text-muted">{t("investorAccount.summary.raising")}</dt><dd className="font-semibold">{summary.currently_raising ? t("common.yes") : t("common.no")}</dd></div>
          </dl>
        </Card>
      ) : null}
      {canSeeInvestorData ? (
        <InvestorPanel row={investor} locale={locale} t={t as unknown as Parameters<typeof InvestorPanel>[0]["t"]} isOwner={isOwner}
          badge={investorCanView ? t("investorAccount.access.panel_badge") : undefined} />
      ) : null}
      <section aria-labelledby="company-posts" className="space-y-4">
        <h2 id="company-posts" className="text-xl font-bold">{t("social.company_posts")}</h2>
        {posts.length ? posts.map((p) => <PostCard key={p.id} post={p} locale={locale} t={t} signedIn={Boolean(viewer)} sectors={sectors} showFollow={false} />)
          : <p className="text-sm text-muted">{isOwner ? t("social.company_no_posts_owner") : t("social.no_posts_yet")}</p>}
      </section>
    </Container>
  );
}

async function supabaseVerified(id: string) {
  const supabase = await serverClient();
  const { data } = await supabase.from("company_verifications").select("company_id").eq("company_id", id).maybeSingle();
  return Boolean(data);
}
