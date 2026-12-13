import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicCompany, getSectors, sectorName } from "@/lib/data";
import { getViewer } from "@/lib/auth/session";
import { countryName } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { Badge, Card, Container } from "@/components/ui/card";
import { CompanyLogo } from "@/components/companies/company-card";
import { ContactReveal } from "@/components/companies/contact-reveal";
import { InvestorPanel } from "@/components/company/investor-panel";
import { serverClient } from "@/lib/supabase/server";
import type { InvestorProfile } from "@/lib/investor";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const c = await getPublicCompany(decodeURIComponent((await params).slug));
  return c ? { title: c.company_name, description: c.one_liner } : {};
}

export default async function CompanyPage({ params }: Props) {
  const { locale, t } = await pageI18n();
  const [c, sectors, viewer] = await Promise.all([getPublicCompany(decodeURIComponent((await params).slug)), getSectors(), getViewer()]);
  if (!c) notFound();
  // Investor data is private for now: only the company's owner and the platform team see it (RLS enforces this too).
  const isOwner = viewer?.company?.id === c.id;
  const canSeeInvestorData = isOwner || viewer?.role === "operator";
  const investor = canSeeInvestorData
    ? ((await (await serverClient()).from("company_investor_profiles").select("*").eq("company_id", c.id).maybeSingle()).data as InvestorProfile | null)
    : null;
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
      <nav aria-label={t("common.breadcrumb")} className="text-sm">
        <Link href={`/${locale}/companies`} className="text-primary hover:underline">{t("companies.title")}</Link>
      </nav>
      <header className="flex flex-wrap items-center gap-4">
        <CompanyLogo name={c.company_name} url={c.logo_url} size={72} />
        <div className="space-y-1">
          <h1 className="text-2xl font-bold sm:text-3xl">{c.company_name}</h1>
          <p className="text-muted">{[c.city, countryName(locale, c.country)].filter(Boolean).join("، ")}</p>
          {c.website ? <a href={c.website} target="_blank" rel="noopener noreferrer nofollow" className="text-sm text-primary underline" dir="ltr">{c.website.replace(/^https?:\/\//, "")}</a> : null}
        </div>
      </header>
      <p className="text-lg">{c.one_liner}</p>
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
      {canSeeInvestorData ? <InvestorPanel row={investor} locale={locale} t={t as unknown as Parameters<typeof InvestorPanel>[0]["t"]} isOwner={isOwner} /> : null}
    </Container>
  );
}
