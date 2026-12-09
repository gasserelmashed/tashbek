import { Card, Container } from "./ui/card";

export function LegalPage({ title, updated, sections }: { title: string; updated: string; sections: { heading: string; body: string }[] }) {
  return (
    <Container className="max-w-3xl">
      <Card className="space-y-5 p-6 sm:p-8">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-sm text-muted">{updated}</p>
        </div>
        {sections.map((s) => (
          <section key={s.heading} className="space-y-1">
            <h2 className="text-lg font-bold">{s.heading}</h2>
            <p className="whitespace-pre-line text-ink">{s.body}</p>
          </section>
        ))}
      </Card>
    </Container>
  );
}
