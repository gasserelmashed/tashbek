import Link from "next/link";
import { Container } from "./ui";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <Container className="grid gap-8 py-10 text-sm sm:grid-cols-4">
        <div>
          <p className="font-semibold">Tashbek</p>
          <p className="mt-2 text-muted">Where startup partnerships are found, structured and tracked.</p>
        </div>
        <FooterCol title="Discover" links={[["Startups", "/startups"], ["Opportunities", "/opportunities"], ["Programs", "/programs"], ["Investors", "/investors"]]} />
        <FooterCol title="Free tools" links={[["Agreement templates", "/templates"], ["Browse by sector", "/sector/fintech"], ["Browse by country", "/country/egypt"]]} />
        <FooterCol title="Platform" links={[["How it works", "/#how-it-works"], ["For programs", "/for-programs"], ["Trust & verification", "/trust"]]} />
      </Container>
      <Container className="border-t border-line py-4 text-xs text-muted">
        Tashbek supplies structure and standard documents, never legal, tax or investment advice. Nothing on this platform is an offer of securities.
      </Container>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="font-medium">{title}</p>
      <ul className="mt-2 space-y-1.5">
        {links.map(([label, href]) => (
          <li key={href}>
            <Link href={href} className="text-muted hover:text-ink">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
