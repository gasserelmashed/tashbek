import Link from "next/link";
import { Badge, Card } from "../ui/card";
import { countryName, getT, href, type Locale } from "@/lib/i18n";
import { sectorName } from "@/lib/data";
import type { PublicCompany, Sector } from "@/lib/types";

export function CompanyLogo({ name, url, size = 48 }: { name: string; url: string | null; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className="shrink-0 rounded-lg border border-line bg-surface object-contain" style={{ width: size, height: size }} />;
  }
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-lg bg-primary-soft font-bold text-primary-strong" style={{ width: size, height: size }}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function CompanyCard({ c, locale, sectors }: { c: PublicCompany; locale: Locale; sectors: Sector[] }) {
  const t = getT(locale);
  return (
    <Card className="flex h-full flex-col gap-3">
      <div className="flex items-center gap-3">
        <CompanyLogo name={c.company_name} url={c.logo_url} />
        <div className="min-w-0">
          <h3 className="truncate font-bold"><Link href={href(locale, `/companies/${c.slug}`)} className="hover:text-primary hover:underline">{c.company_name}</Link></h3>
          <p className="text-sm text-muted">{[c.city, countryName(locale, c.country)].filter(Boolean).join("، ")}</p>
        </div>
      </div>
      <p className="text-sm">{c.one_liner}</p>
      <div className="mt-auto flex flex-wrap gap-1.5">
        <Badge tone="primary">{t(`enums.stage.${c.stage}`)}</Badge>
        {c.sectors.map((s) => <Badge key={s}>{sectorName(sectors, s, locale)}</Badge>)}
      </div>
    </Card>
  );
}
