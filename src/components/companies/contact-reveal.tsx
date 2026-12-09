"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { contactFor } from "@/lib/actions/founder";
import { Button } from "../ui/button";

export function ContactReveal({ slug }: { slug: string }) {
  const t = useTranslations("companies");
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [pending, start] = useTransition();
  if (email) return <a href={`mailto:${email}`} className="font-semibold text-primary underline" dir="ltr">{email}</a>;
  if (email === null) return <p className="text-sm text-muted">{t("contact_unavailable")}</p>;
  return (
    <Button variant="secondary" disabled={pending} onClick={() => start(async () => setEmail(await contactFor(slug)))}>
      {t("show_contact")}
    </Button>
  );
}
