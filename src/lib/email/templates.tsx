// Email templates as React Email components, in both languages. Arabic emails set dir="rtl" on
// the table structure itself: a table-based email does not inherit page styles.
// Copy rules: the subject names the specific thing; the AI fit sentence is the body; one primary button.

import { Body, Button, Container, Head, Hr, Html, Img, Link, Preview, Section, Text } from "@react-email/components";
import { formatDate, getT, type Locale } from "../i18n";
import { SITE_URL } from "../supabase/env";

type Base = { locale: Locale; unsubscribeUrl: string; pixelUrl?: string };
/** Account emails (invitations, decisions) are not marketing: no unsubscribe footer. */
export type LayoutProps = { locale: Locale; unsubscribeUrl?: string; pixelUrl?: string };

const font = "'Segoe UI', Tahoma, Arial, sans-serif";

export function Layout({ locale, unsubscribeUrl, pixelUrl, preview, children }: LayoutProps & { preview: string; children: React.ReactNode }) {
  const t = getT(locale);
  const rtl = locale === "ar";
  const align = rtl ? "right" : "left";
  return (
    <Html lang={locale} dir={rtl ? "rtl" : "ltr"}>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: "#fafafa", margin: 0, padding: "24px 0", fontFamily: font }}>
        <Container dir={rtl ? "rtl" : "ltr"} style={{ backgroundColor: "#ffffff", maxWidth: 560, padding: 24, borderRadius: 8, textAlign: align, direction: rtl ? "rtl" : "ltr" }}>
          <Text style={{ fontSize: 15, fontWeight: 700, color: "#0a0a0a", margin: "0 0 16px", textAlign: align }}>{t("brand.name")}</Text>
          {children}
          <Hr style={{ borderColor: "#e5e5e5", margin: "24px 0 12px" }} />
          <Text style={{ fontSize: 12, color: "#525252", margin: 0, textAlign: align }}>
            {unsubscribeUrl ? (
              <>
                <Link href={unsubscribeUrl} style={{ color: "#525252" }}>{t("email.unsubscribe")}</Link>
                {" · "}
                <Link href={`${SITE_URL}/${locale}/settings/notifications`} style={{ color: "#525252" }}>{t("email.settings")}</Link>
              </>
            ) : t("email.account_footer")}
          </Text>
          {pixelUrl ? <Img src={pixelUrl} width="1" height="1" alt="" style={{ display: "block", border: 0 }} /> : null}
        </Container>
      </Body>
    </Html>
  );
}

export const h1 = { fontSize: 20, fontWeight: 700, color: "#0a0a0a", margin: "0 0 8px" } as const;
export const p = { fontSize: 15, lineHeight: "24px", color: "#0a0a0a", margin: "0 0 12px" } as const;
export const muted = { fontSize: 13, color: "#525252", margin: "0 0 4px" } as const;
export const button = { backgroundColor: "#0a0a0a", color: "#ffffff", padding: "12px 20px", borderRadius: 999, fontSize: 15, fontWeight: 600, textDecoration: "none" } as const;
export const card = { border: "1px solid #e5e5e5", borderRadius: 8, padding: 16, margin: "0 0 12px" } as const;

export type DigestItem = { title: string; type: string; reason: string; deadline: string; daysLeft: number; url: string };

export function WelcomeEmail(props: Base & { companyName: string }) {
  const t = getT(props.locale);
  return (
    <Layout {...props} preview={t("email.welcome.preview", { company: props.companyName })}>
      <Text style={h1}>{t("email.welcome.heading", { company: props.companyName })}</Text>
      <Text style={p}>{t("email.welcome.body")}</Text>
      <Button href={`${SITE_URL}/${props.locale}/dashboard`} style={button}>{t("email.welcome.cta")}</Button>
    </Layout>
  );
}

export function DigestEmail(props: Base & {
  matches: DigestItem[]; moreCount: number; closingSaved: DigestItem[]; companyMatch: { name: string; suggestion: string; url: string } | null;
}) {
  const t = getT(props.locale);
  const first = props.matches[0] ?? props.closingSaved[0];
  return (
    <Layout {...props} preview={first ? first.reason || first.title : t("email.digest.heading")}>
      <Text style={h1}>{t("email.digest.heading")}</Text>
      {props.matches.map((m) => (
        <Section key={m.url} style={card}>
          <Text style={muted}>{m.type} · {t("email.deadline", { date: formatDate(props.locale, m.deadline), days: m.daysLeft })}</Text>
          <Text style={{ ...p, fontWeight: 700, margin: "0 0 6px" }}><Link href={m.url} style={{ color: "#0a0a0a" }}>{m.title}</Link></Text>
          <Text style={{ ...p, margin: 0 }}>{m.reason}</Text>
        </Section>
      ))}
      {props.moreCount > 0 ? (
        <Text style={p}><Link href={`${SITE_URL}/${props.locale}/matches`} style={{ color: "#0a0a0a" }}>{t("email.digest.more", { count: props.moreCount })}</Link></Text>
      ) : null}
      {props.closingSaved.length ? (
        <>
          <Text style={{ ...h1, fontSize: 16, marginTop: 16 }}>{t("email.digest.closing")}</Text>
          {props.closingSaved.map((s) => (
            <Text key={s.url} style={p}>
              <Link href={s.url} style={{ color: "#0a0a0a" }}>{s.title}</Link> — {t("email.days_left", { days: s.daysLeft })}
            </Text>
          ))}
        </>
      ) : null}
      {props.companyMatch ? (
        <Section style={card}>
          <Text style={{ ...h1, fontSize: 16 }}>{t("email.digest.company_match", { name: props.companyMatch.name })}</Text>
          <Text style={{ ...p, margin: 0 }}>{props.companyMatch.suggestion}</Text>
        </Section>
      ) : null}
      <Button href={`${SITE_URL}/${props.locale}/matches`} style={button}>{t("email.digest.cta")}</Button>
    </Layout>
  );
}

export function UrgentEmail(props: Base & { item: DigestItem }) {
  const t = getT(props.locale);
  return (
    <Layout {...props} preview={props.item.reason}>
      <Text style={muted}>{props.item.type} · {t("email.deadline", { date: formatDate(props.locale, props.item.deadline), days: props.item.daysLeft })}</Text>
      <Text style={h1}>{props.item.title}</Text>
      <Text style={p}>{props.item.reason}</Text>
      <Button href={props.item.url} style={button}>{t("email.urgent.cta")}</Button>
    </Layout>
  );
}

export function CompanyMatchEmail(props: Base & { name: string; suggestion: string; firstStep: string; url: string }) {
  const t = getT(props.locale);
  return (
    <Layout {...props} preview={props.suggestion}>
      <Text style={h1}>{t("email.company_match.heading", { name: props.name })}</Text>
      <Text style={p}>{props.suggestion}</Text>
      <Text style={{ ...p, color: "#525252" }}>{t("email.company_match.first_step", { step: props.firstStep })}</Text>
      <Button href={props.url} style={button}>{t("email.company_match.cta")}</Button>
    </Layout>
  );
}

export function DeadlineReminderEmail(props: Base & { item: DigestItem }) {
  const t = getT(props.locale);
  return (
    <Layout {...props} preview={t("email.days_left", { days: props.item.daysLeft })}>
      <Text style={h1}>{props.item.title}</Text>
      <Text style={p}>{t("email.reminder.body", { days: props.item.daysLeft, date: formatDate(props.locale, props.item.deadline) })}</Text>
      <Button href={props.item.url} style={button}>{t("email.reminder.cta")}</Button>
    </Layout>
  );
}

export type IntroEmailItem = { name: string; kind: string; reasons: string[] };

/** Weekly Tashbek: this week's intros, Sunday morning. Answers happen on the site, privately. */
export function IntrosEmail(props: Base & { items: IntroEmailItem[] }) {
  const t = getT(props.locale);
  return (
    <Layout {...props} preview={t("email.intros.preview", { count: props.items.length })}>
      <Text style={h1}>{t("email.intros.heading", { count: props.items.length })}</Text>
      <Text style={p}>{t("email.intros.body")}</Text>
      {props.items.map((i) => (
        <Section key={i.name} style={card}>
          <Text style={muted}>{i.kind}</Text>
          <Text style={{ ...p, fontWeight: 700, margin: "0 0 6px" }}>{i.name}</Text>
          {i.reasons.map((r) => <Text key={r} style={{ ...p, margin: "0 0 2px" }}>• {r}</Text>)}
        </Section>
      ))}
      <Text style={{ ...p, color: "#525252" }}>{t("email.intros.private")}</Text>
      <Button href={`${SITE_URL}/${props.locale}/intros`} style={button}>{t("email.intros.cta")}</Button>
    </Layout>
  );
}
