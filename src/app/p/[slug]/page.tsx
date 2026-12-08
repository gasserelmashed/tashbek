import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, Container, PageHeader, Pill } from "@/components/ui";
import { catalog } from "@/lib/data";
import { SECTOR, STAGE, label } from "@/lib/taxonomy";

export const metadata: Metadata = { title: "Program console", robots: { index: false } };

export async function generateStaticParams() {
  const { programs } = await catalog();
  const list = programs.map((p) => ({ slug: p.slug }));
  return list.length ? list : [{ slug: "__none__" }];
}

const RUBRIC = ["Team", "Market", "Traction", "Fit with program"];

// Tenancy boundary: every program-scoped row carries the organization id.
export default async function ProgramConsole({ params }: PageProps<"/p/[slug]">) {
  const { slug } = await params;
  const { getOrg, startups } = await catalog(slug);
  const program = getOrg(slug);
  if (!program?.program) notFound();
  const applicants = startups.map((s, i) => ({
    s,
    status: ["Submitted", "Under review", "Interview", "Under review", "Submitted", "Decided"][i % 6],
    scores: RUBRIC.map((_, j) => ((i + j * 2) % 4) + 2),
    conflict: s.slug === "masarat",
  }));

  return (
    <>
      <PageHeader eyebrow={`${program.name} · Program console`} title="Cohort 5 intake" lead={`Deadline ${program.program.deadline} · ${applicants.length} applications · profiles arrive verified and structured, not as free text.`} />
      <Container className="grid gap-6 py-8 lg:grid-cols-[1fr_260px]">
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface text-xs text-muted">
              <tr>
                <th className="px-3 py-2 text-start font-medium">Startup</th>
                <th className="px-3 py-2 text-start font-medium">Stage</th>
                {RUBRIC.map((r) => <th key={r} className="px-3 py-2 text-start font-medium">{r}</th>)}
                <th className="px-3 py-2 text-start font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {applicants.map(({ s, status, scores, conflict }) => (
                <tr key={s.slug}>
                  <td className="px-3 py-2">
                    <p className="font-medium">{s.name}</p>
                    <p className="text-xs text-muted">{label(SECTOR, s.sector)}</p>
                    {conflict && <Pill tone="warn">Reviewer conflict flagged</Pill>}
                  </td>
                  <td className="px-3 py-2">{label(STAGE, s.stage)}</td>
                  {scores.map((n, i) => <td key={i} className="px-3 py-2 tabular-nums">{n}/5</td>)}
                  <td className="px-3 py-2"><Pill>{status}</Pill></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <aside className="space-y-3">
          <Card className="p-4 text-sm">
            <p className="font-medium">Reviewers</p>
            <ul className="mt-2 space-y-1 text-muted">
              <li>2 assigned per application</li>
              <li>Conflicts flagged where a reviewer is connected to the applicant</li>
            </ul>
          </Card>
          <Card className="p-4 text-sm">
            <p className="font-medium">Reporting</p>
            <p className="mt-1 text-muted">Export a funder or government report when the cohort closes.</p>
            <button className="mt-3 rounded-md border border-line px-3 py-1.5 text-sm" disabled>Export (V1.5)</button>
          </Card>
        </aside>
      </Container>
    </>
  );
}
