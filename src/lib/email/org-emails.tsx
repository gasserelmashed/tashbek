// Account emails for accelerators: invitations, application received, and the decision.
// They use the same layout as the founder emails, without an unsubscribe footer (they are not marketing).

import { Button, Text } from "@react-email/components";
import { formatDate, getT, type Locale } from "../i18n";
import { Layout, button, card, h1, muted, p } from "./templates";

type Props = { locale: Locale };

/** An invitation to join an accelerator's team (also the approval email for the contact person). */
export function OrgInviteEmail(props: Props & { orgName: string; inviter: string | null; role: "admin" | "member"; url: string; expiresAt: string; approved?: boolean }) {
  const t = getT(props.locale);
  const heading = props.approved ? t("email.org_invite.approved_heading", { org: props.orgName }) : t("email.org_invite.heading", { org: props.orgName });
  return (
    <Layout locale={props.locale} preview={heading}>
      <Text style={h1}>{heading}</Text>
      <Text style={p}>
        {props.approved
          ? t("email.org_invite.approved_body")
          : props.inviter
            ? t("email.org_invite.body_from", { inviter: props.inviter, org: props.orgName })
            : t("email.org_invite.body", { org: props.orgName })}
      </Text>
      <Text style={p}>{t(props.role === "admin" ? "email.org_invite.role_admin" : "email.org_invite.role_member")}</Text>
      <Button href={props.url} style={button}>{t("email.org_invite.cta")}</Button>
      <Text style={{ ...muted, marginTop: 16 }}>{t("email.org_invite.expires", { date: formatDate(props.locale, props.expiresAt) })}</Text>
      <Text style={muted}>{t("email.org_invite.ignore")}</Text>
    </Layout>
  );
}

/** To the person who filled in the join form. */
export function OrgApplicationReceivedEmail(props: Props & { name: string; orgName: string }) {
  const t = getT(props.locale);
  return (
    <Layout locale={props.locale} preview={t("email.org_received.heading", { org: props.orgName })}>
      <Text style={h1}>{t("email.org_received.heading", { org: props.orgName })}</Text>
      <Text style={p}>{t("email.org_received.greeting", { name: props.name })}</Text>
      <Text style={p}>{t("email.org_received.body")}</Text>
      <Text style={muted}>{t("email.org_received.reply")}</Text>
    </Layout>
  );
}

export function OrgApplicationRejectedEmail(props: Props & { name: string; orgName: string; note: string | null }) {
  const t = getT(props.locale);
  return (
    <Layout locale={props.locale} preview={t("email.org_rejected.heading", { org: props.orgName })}>
      <Text style={h1}>{t("email.org_rejected.heading", { org: props.orgName })}</Text>
      <Text style={p}>{t("email.org_received.greeting", { name: props.name })}</Text>
      <Text style={p}>{t("email.org_rejected.body")}</Text>
      {props.note ? <Text style={{ ...p, ...card }}>{props.note}</Text> : null}
      <Text style={muted}>{t("email.org_received.reply")}</Text>
    </Layout>
  );
}

/** To the platform team: someone applied. */
export function NewOrgApplicationEmail(props: Props & { orgName: string; kind: string; contact: string; country: string; description: string; url: string }) {
  const t = getT(props.locale);
  return (
    <Layout locale={props.locale} preview={t("email.org_new_application.heading", { org: props.orgName })}>
      <Text style={h1}>{t("email.org_new_application.heading", { org: props.orgName })}</Text>
      <Text style={muted}>{props.kind} · {props.country} · {props.contact}</Text>
      <Text style={{ ...p, ...card }}>{props.description}</Text>
      <Button href={props.url} style={button}>{t("email.org_new_application.cta")}</Button>
    </Layout>
  );
}
