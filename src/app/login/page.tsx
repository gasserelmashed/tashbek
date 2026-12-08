import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { Container, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <PageHeader title="Sign in or create an account" lead="One account for every role you play. Your email is never shown on your profile." />
      <Container className="py-8">
        <Suspense>
          <AuthForm searchParams={searchParams} />
        </Suspense>
      </Container>
    </>
  );
}
