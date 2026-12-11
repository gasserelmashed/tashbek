import { BadgeCheck, ClipboardList, Mail, Sparkles, Users } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { countryOptions } from "@/lib/i18n";
import { pageI18n } from "@/lib/page";
import { Card, Container } from "@/components/ui/card";
import { JoinForm } from "@/components/org/join-form";

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("join.meta_title"), description: t("join.subtitle") };
}

/** Public page: what Tashbek offers accelerators, how joining works, and the application form. */
export default async function JoinAsOrganizationPage() {
  const { locale, t } = await pageI18n();
  const viewer = await getViewer();
  const benefits = [
    { icon: Sparkles, title: t("join.benefit_match_title"), body: t("join.benefit_match_body") },
    { icon: ClipboardList, title: t("join.benefit_apply_title"), body: t("join.benefit_apply_body") },
    { icon: Users, title: t("join.benefit_team_title"), body: t("join.benefit_team_body") },
  ];
  const steps = [t("join.step_1"), t("join.step_2"), t("join.step_3")];
  return (
    <Container className="space-y-10 py-8">
      <section className="space-y-3 text-center">
        <p className="text-sm font-semibold text-primary">{t("join.eyebrow")}</p>
        <h1 className="text-3xl font-bold sm:text-4xl">{t("join.title")}</h1>
        <p className="mx-auto max-w-2xl text-lg text-muted">{t("join.subtitle")}</p>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {benefits.map(({ icon: Icon, title, body }) => (
          <Card key={title} className="space-y-2">
            <Icon className="size-6 text-primary" aria-hidden="true" />
            <h2 className="font-bold">{title}</h2>
            <p className="text-sm text-muted">{body}</p>
          </Card>
        ))}
      </section>

      <section className="grid gap-8 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-4">
          <h2 className="text-xl font-bold">{t("join.how_title")}</h2>
          <ol className="space-y-3">
            {steps.map((s, i) => (
              <li key={s} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary-strong">{i + 1}</span>
                <span className="text-sm">{s}</span>
              </li>
            ))}
          </ol>
          <div className="flex gap-2 rounded-xl border border-line bg-bg p-4 text-sm text-muted">
            <BadgeCheck className="size-5 shrink-0 text-success" aria-hidden="true" />
            <p>{t("join.review_note")}</p>
          </div>
          <div className="flex gap-2 rounded-xl border border-line bg-bg p-4 text-sm text-muted">
            <Mail className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <p>{t("join.team_note")}</p>
          </div>
        </div>
        <Card id="apply" className="space-y-4">
          <div>
            <h2 className="text-xl font-bold">{t("join.form_title")}</h2>
            <p className="text-sm text-muted">{t("join.form_description")}</p>
          </div>
          <JoinForm countries={countryOptions(locale)} defaultEmail={viewer?.email} />
        </Card>
      </section>
    </Container>
  );
}
