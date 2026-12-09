"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { useLang } from "@/lib/use-lang";
import { saveNotificationSettings } from "@/lib/actions/founder";
import { Button } from "../ui/button";
import { Checkbox, Field, Select } from "../ui/form";
import { Alert, Card } from "../ui/card";

export type NotificationPrefs = {
  notify_opportunity_matches: boolean; notify_company_matches: boolean; notify_deadline_reminders: boolean; notify_weekly_digest: boolean;
  email_cap_per_week: number; locale: "ar" | "en"; marketing_unsubscribed_at: string | null;
};

export function NotificationForm({ prefs }: { prefs: NotificationPrefs }) {
  const t = useTranslations();
  const locale = useLang();
  const [state, action, pending] = useActionState(saveNotificationSettings, null);
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="locale" value={locale} />
      {state && "ok" in state ? <Alert tone="success">{t("settings.saved")}</Alert> : null}
      {state && "error" in state ? <Alert tone="danger">{t(state.error as never)}</Alert> : null}
      {prefs.marketing_unsubscribed_at ? (
        <Alert tone="warning" title={t("settings.notifications.unsubscribed_title")}>
          <Checkbox id="resubscribe" label={t("settings.notifications.resubscribe")} />
        </Alert>
      ) : null}
      <Card className="space-y-4">
        <h2 className="font-bold">{t("settings.notifications.emails_title")}</h2>
        <Checkbox id="notify_weekly_digest" label={t("settings.notifications.weekly_digest")} hint={t("settings.notifications.weekly_digest_hint")} defaultChecked={prefs.notify_weekly_digest} />
        <Checkbox id="notify_opportunity_matches" label={t("settings.notifications.opportunity_matches")} hint={t("settings.notifications.opportunity_matches_hint")} defaultChecked={prefs.notify_opportunity_matches} />
        <Checkbox id="notify_company_matches" label={t("settings.notifications.company_matches")} hint={t("settings.notifications.company_matches_hint")} defaultChecked={prefs.notify_company_matches} />
        <Checkbox id="notify_deadline_reminders" label={t("settings.notifications.deadline_reminders")} hint={t("settings.notifications.deadline_reminders_hint")} defaultChecked={prefs.notify_deadline_reminders} />
      </Card>
      <Card className="grid gap-5 sm:grid-cols-2">
        <Field id="email_cap_per_week" label={t("settings.notifications.cap")} hint={t("settings.notifications.cap_hint")} required>
          {(a) => (
            <Select {...a} name="email_cap_per_week" defaultValue={String(prefs.email_cap_per_week)}>
              {[1, 2, 3].map((n) => <option key={n} value={n}>{t("settings.notifications.cap_option", { count: n })}</option>)}
            </Select>
          )}
        </Field>
        <Field id="email_locale" label={t("settings.notifications.email_language")} required>
          {(a) => (
            <Select {...a} name="email_locale" defaultValue={prefs.locale}>
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </Select>
          )}
        </Field>
      </Card>
      <Button type="submit" disabled={pending}>{pending ? t("common.saving") : t("common.save_changes")}</Button>
    </form>
  );
}
