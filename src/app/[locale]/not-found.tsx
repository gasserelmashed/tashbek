import Link from "next/link";
import { Container } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { pageI18n } from "@/lib/page";

export default async function NotFound() {
  const { locale, t } = await pageI18n();
  return (
    <Container className="flex flex-col items-center py-20 text-center">
      <p className="text-5xl font-bold text-primary">404</p>
      <h1 className="mt-4 text-2xl font-bold">{t("errors.not_found_title")}</h1>
      <p className="mt-2 max-w-md text-muted">{t("errors.not_found_body")}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href={`/${locale}/opportunities`} className={buttonVariants()}>{t("errors.browse")}</Link>
        <Link href={`/${locale}`} className={buttonVariants({ variant: "secondary" })}>{t("errors.home")}</Link>
      </div>
    </Container>
  );
}
