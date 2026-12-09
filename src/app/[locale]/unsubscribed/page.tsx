import Link from "next/link";
import { one, pageI18n, type SearchParams } from "@/lib/page";
import { Alert, Card, Container } from "@/components/ui/card";

export default async function UnsubscribedPage({ searchParams }: { searchParams: SearchParams }) {
  const { locale, t } = await pageI18n();
  const invalid = one((await searchParams).invalid);
  return (
    <Container className="max-w-xl">
      <Card className="space-y-3 p-6">
        <h1 className="text-xl font-bold">{invalid ? t("unsubscribed.invalid_title") : t("unsubscribed.title")}</h1>
        {invalid ? <Alert tone="warning">{t("unsubscribed.invalid_body")}</Alert> : <p>{t("unsubscribed.body")}</p>}
        <Link href={`/${locale}/settings/notifications`} className="font-semibold text-primary underline">{t("unsubscribed.manage")}</Link>
      </Card>
    </Container>
  );
}
