import { ButtonLink, Container } from "@/components/ui";

export default function NotFound() {
  return (
    <Container className="py-24 text-center">
      <h1 className="text-2xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="mt-2 text-muted">The listing may have closed or the profile may have moved.</p>
      <div className="mt-6 flex justify-center gap-3">
        <ButtonLink href="/opportunities">Browse open roles</ButtonLink>
        <ButtonLink href="/startups" variant="secondary">Browse startups</ButtonLink>
      </div>
    </Container>
  );
}
