"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Container } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("errors");
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Container className="flex flex-col items-center py-20 text-center">
      <h1 className="text-2xl font-bold">{t("crash_title")}</h1>
      <p className="mt-2 max-w-md text-muted">{t("crash_body")}</p>
      <Button className="mt-6" onClick={() => retry()}>{t("retry")}</Button>
    </Container>
  );
}
