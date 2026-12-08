import type { Metadata } from "next";
import Link from "next/link";
import { Avatar, Container, PageHeader, Pill, VerificationBadge } from "@/components/ui";
import { catalog } from "@/lib/data";
import { COUNTRY, SECTOR, label } from "@/lib/taxonomy";

export const metadata: Metadata = {
  title: "Accelerators and incubators",
  description: "Open programs in Egypt and the Gulf, with equity taken, cohort size and deadlines up front.",
};

export default async function ProgramsPage() {
  const { programs } = await catalog();
  const sorted = [...programs].sort((a, b) => (a.program!.deadline < b.program!.deadline ? -1 : 1));
  return (
    <>
      <PageHeader eyebrow="Programs" title="Accelerators and incubators" lead="Terms, equity taken and deadlines up front. Applications pre-fill from your startup profile." />
      <Container className="py-8">
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface text-start text-xs text-muted">
              <tr>
                <th className="px-4 py-2 text-start font-medium">Program</th>
                <th className="px-4 py-2 text-start font-medium">Focus</th>
                <th className="px-4 py-2 text-start font-medium">Terms</th>
                <th className="px-4 py-2 text-start font-medium">Cohort</th>
                <th className="px-4 py-2 text-start font-medium">Deadline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sorted.map((p) => (
                <tr key={p.slug} className="hover:bg-surface/60">
                  <td className="px-4 py-3">
                    <Link href={`/programs/${p.slug}`} className="flex items-center gap-3">
                      <Avatar name={p.name} size="sm" />
                      <span>
                        <span className="block font-medium">{p.name}</span>
                        <span className="block text-xs text-muted">{p.city}, {label(COUNTRY, p.country)}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{p.program!.focus.map((f) => <Pill key={f}>{label(SECTOR, f)}</Pill>)}</div></td>
                  <td className="px-4 py-3">{p.program!.equityTaken}</td>
                  <td className="px-4 py-3">{p.program!.cohortSize}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{p.program!.deadline}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">Profiles marked unclaimed were built from public information. <VerificationBadge companyVerified /> means the organization&apos;s registration was checked.</p>
      </Container>
    </>
  );
}
