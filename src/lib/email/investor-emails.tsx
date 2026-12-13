// Account emails for investor accounts: a new application (to the platform team), the decision (to
// the investor), an access request (to the company owner) and its approval (to the investor).
// Same layout as the accelerator emails; no unsubscribe footer (they answer something someone did).

import { Button, Text } from "@react-email/components";
import type { Locale } from "../i18n";
import { Layout, button, card, h1, muted, p } from "./templates";

export function InvestorNoticeEmail(props: {
  locale: Locale; heading: string; body: string; note?: string | null; meta?: string | null; cta: string; url: string; footer?: string | null;
}) {
  return (
    <Layout locale={props.locale} preview={props.heading}>
      <Text style={h1}>{props.heading}</Text>
      {props.meta ? <Text style={muted}>{props.meta}</Text> : null}
      <Text style={p}>{props.body}</Text>
      {props.note ? <Text style={{ ...p, ...card, whiteSpace: "pre-line" }}>{props.note}</Text> : null}
      <Button href={props.url} style={button}>{props.cta}</Button>
      {props.footer ? <Text style={{ ...muted, marginTop: 16 }}>{props.footer}</Text> : null}
    </Layout>
  );
}
