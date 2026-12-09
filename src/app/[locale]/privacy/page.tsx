import { LegalPage } from "@/components/legal-page";
import { pageI18n } from "@/lib/page";

const SECTIONS = ["s1", "s2", "s3", "s4", "s5", "s6"] as const;

export async function generateMetadata() {
  const { t } = await pageI18n();
  return { title: t("legal.privacy.title") };
}

export default async function Page() {
  const { t } = await pageI18n();
  return (
    <LegalPage
      title={t("legal.privacy.title")}
      updated={t("legal.updated")}
      sections={SECTIONS.map((s) => ({ heading: t(`legal.privacy.${s}_title`), body: t(`legal.privacy.${s}_body`) }))}
    />
  );
}
