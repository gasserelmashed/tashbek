import Link from "next/link";
import { CalendarClock, Handshake, Lock, Settings2, UsersRound } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { introIdentities } from "@/lib/intro-identities";
import { serverClient } from "@/lib/supabase/server";
import { getSectors, sectorName } from "@/lib/data";
import { formatDate, href, type Locale, type getT } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { SITE_URL } from "@/lib/supabase/env";
import { cairoWeekStart, sortIntros, type Intro, type IntroSettings } from "@/lib/intros";
import { Card, Container } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ShareButton } from "@/components/social/interactive";
import { IntroCard } from "@/components/intros/intro-card";
import { IntroSettingsForm } from "@/components/intros/settings-form";

type T = ReturnType<typeof getT>;

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("intros.title"), description: t("intros.tagline"), robots: { index: false } };
}

/** How Weekly Tashbek works, in three lines. */
function HowItWorks({ t }: { t: T }) {
  const steps = [
    { icon: CalendarClock, title: t("intros.how.1_title"), body: t("intros.how.1_body") },
    { icon: Lock, title: t("intros.how.2_title"), body: t("intros.how.2_body") },
    { icon: Handshake, title: t("intros.how.3_title"), body: t("intros.how.3_body") },
  ];
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={i} className="flex gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-surface">
            <s.icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span>
            <span className="block text-sm font-semibold">{s.title}</span>
            <span className="block text-[0.8125rem] text-muted">{s.body}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function IntroHeader({ t, children }: { t: T; children?: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-xl font-bold">{t("intros.title")}</h1>
        <p className="text-sm text-muted">{t("intros.tagline")}</p>
      </div>
      <HowItWorks t={t} />
      {children}
    </div>
  );
}

/** The next Sunday 08:00 Cairo, when the next round runs. */
function nextRound(locale: Locale) {
  const week = cairoWeekStart();
  const d = new Date(`${week}T06:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7);
  return formatDate(locale, d, { weekday: "long", day: "numeric", month: "long" });
}

/** Weekly Tashbek: this week's introductions, and the way in for people who haven't turned it on. */
export default async function IntrosPage() {
  const { locale, t } = await pageI18n();
  const viewer = await getViewer();
  const next = href(locale, "/intros");

  if (!viewer) {
    return (
      <Container className="max-w-2xl">
        <IntroHeader t={t}>
          <div className="flex gap-2 pt-2">
            <Link href={href(locale, "/signup")} className={buttonVariants({ className: "flex-1" })}>{t("intros.join_cta")}</Link>
            <Link href={`${href(locale, "/login")}?next=${encodeURIComponent(next)}`} className={buttonVariants({ variant: "secondary" })}>{t("nav.sign_in")}</Link>
          </div>
        </IntroHeader>
      </Container>
    );
  }

  const identities = introIdentities(viewer, t);
  const supabase = await serverClient();
  const [{ data: settingsRow }, { data: rows }, sectors] = await Promise.all([
    supabase.from("intro_settings").select("*").eq("user_id", viewer.id).maybeSingle(),
    supabase.rpc("my_intros"),
    getSectors(),
  ]);
  const settings = (settingsRow ?? null) as IntroSettings | null;

  if (!identities.length) {
    return (
      <Container className="max-w-2xl">
        <IntroHeader t={t}>
          <Card className="space-y-2 p-4 text-sm">
            <p className="font-semibold">{t("intros.no_identity_title")}</p>
            <p className="text-muted">{t("intros.no_identity_body")}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link className={buttonVariants({ size: "sm" })} href={href(locale, "/onboarding")}>{t("social.become.company")}</Link>
              <Link className={buttonVariants({ size: "sm", variant: "secondary" })} href={href(locale, "/talent/profile")}>{t("social.become.talent")}</Link>
              <Link className={buttonVariants({ size: "sm", variant: "secondary" })} href={href(locale, "/investor/profile")}>{t("social.become.investor")}</Link>
            </div>
          </Card>
        </IntroHeader>
      </Container>
    );
  }

  const intros = sortIntros((rows ?? []) as Intro[]);
  if (!settings?.enabled && !intros.length) {
    return (
      <Container className="max-w-2xl">
        <IntroHeader t={t}>
          <Card className="p-4">
            <IntroSettingsForm identities={identities} current={settings} firstTime />
          </Card>
        </IntroHeader>
      </Container>
    );
  }

  const week = cairoWeekStart();
  const thisWeek = intros.filter((i) => i.week_start >= week || i.state === "new" || i.state === "waiting");
  const earlier = intros.filter((i) => !thisWeek.includes(i));
  const name = (slug: string) => sectorName(sectors, slug, locale);

  return (
    <Container className="max-w-2xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-bold">{t("intros.title")}</h1>
          <p className="text-sm text-muted">{settings?.enabled ? t("intros.next_round", { date: nextRound(locale) }) : t("intros.paused")}</p>
        </div>
        <Link href={href(locale, "/intros/settings")} className={buttonVariants({ size: "sm", variant: "secondary" })}>
          <Settings2 className="size-4" strokeWidth={1.75} aria-hidden="true" />{t("intros.settings")}
        </Link>
      </div>

      <section aria-labelledby="this-week" className="space-y-2">
        <h2 id="this-week" className="text-base font-semibold">{t("intros.this_week")}</h2>
        {thisWeek.length ? (
          <div className="app-bleed border-t border-line">
            {thisWeek.map((i) => <IntroCard key={i.id} intro={i} locale={locale} t={t} sectorName={name} />)}
          </div>
        ) : (
          <Card className="space-y-3 px-5 py-8 text-center">
            <UsersRound className="mx-auto size-6 text-muted" strokeWidth={1.75} aria-hidden="true" />
            <p className="font-semibold">{t("intros.none_title")}</p>
            <p className="mx-auto max-w-sm text-sm text-muted">{t("intros.none_body", { date: nextRound(locale) })}</p>
            <div className="flex justify-center">
              <ShareButton url={`${SITE_URL}/${locale}/intros`} title={t("intros.invite_title")} label={t("intros.invite")} />
            </div>
          </Card>
        )}
      </section>

      {earlier.length ? (
        <section aria-labelledby="earlier" className="mt-6 space-y-2">
          <h2 id="earlier" className="text-base font-semibold">{t("intros.earlier")}</h2>
          <div className="app-bleed border-t border-line">
            {earlier.map((i) => <IntroCard key={i.id} intro={i} locale={locale} t={t} sectorName={name} />)}
          </div>
        </section>
      ) : null}
    </Container>
  );
}
