import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth-form";
import { Container } from "@/components/ui";
import { getViewer } from "@/lib/data";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Container className="max-w-md py-12 sm:py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-1 text-muted">Sign in to see your requests, matches and messages.</p>
      <div className="mt-6">
        <Suspense>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
    </Container>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" && params.next.startsWith("/") && !params.next.startsWith("//") ? params.next : "/dashboard";
  if (params.mode === "up") redirect("/join"); // old links
  if (await getViewer()) redirect(next);
  return <SignInForm next={next} linkError={params.error === "link"} />;
}
