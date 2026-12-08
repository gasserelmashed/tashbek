import type { Metadata } from "next";
import Link from "next/link";
import { Card, Container, PageHeader, Pill } from "@/components/ui";
import { matchesForBuilder } from "@/lib/matching";
import { getPerson, opportunities, organizations, people } from "@/lib/seed";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

// Demo viewer: a builder who is also active on the platform.
export default function DashboardPage() {
  const me = getPerson("omar-farouk")!;
  const suggestions = matchesForBuilder(me, opportunities, organizations, people).slice(0, 3);
  return (
    <>
      <PageHeader eyebrow="Dashboard" title={`Welcome back, ${me.name.split(" ")[0]}`} lead="Needs action first, then suggestions, then activity." />
      <Container className="grid gap-6 py-8 lg:grid-cols-3">
        <Zone title="Needs action">
          <Item tone="warn" title="Masarat accepted your intro" body="Reply within 7 days to keep your response rate. The compatibility report is ready." href="/messages" />
          <Item title="Finish your history verification" body="One document left. Verified history raises your ranking for co-founder roles." href="/trust" />
          <Item title="Raseed asked a screening question" body="“What is the largest system you have shipped alone?”" href="/opportunities/raseed-cto" />
        </Zone>
        <Zone title="Suggested for you">
          {suggestions.map((m) => (
            <Item key={m.opportunity.id} title={m.opportunity.title} body={m.reasons.slice(0, 2).join(" · ")} href={`/opportunities/${m.opportunity.id}`} meta={`Fit ${m.score}`} />
          ))}
          <Link href="/matches" className="text-sm text-accent">All matches →</Link>
        </Zone>
        <Zone title="Activity">
          <Item title="Deskless viewed your profile" body="2 days ago" />
          <Item title="Your request to Zar3a expired" body="No reply in 7 days. Your intro credit was returned." />
          <Item title="Weekly digest sent" body="4 new roles fit your terms" />
        </Zone>
      </Container>
    </>
  );
}

function Zone({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Item({ title, body, href, meta, tone }: { title: string; body: string; href?: string; meta?: string; tone?: "warn" }) {
  const inner = (
    <Card className={`p-3 ${href ? "hover:border-muted/40" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium">{title}</p>
        {meta && <Pill>{meta}</Pill>}
        {tone === "warn" && <Pill tone="warn">Due in 5d</Pill>}
      </div>
      <p className="mt-0.5 text-xs text-muted">{body}</p>
    </Card>
  );
  return href ? <Link href={href} className="block">{inner}</Link> : inner;
}
