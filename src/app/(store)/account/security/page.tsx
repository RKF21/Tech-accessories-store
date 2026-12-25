import { Suspense } from "react";

import SecurityContent from "@/components/account/security-content";

export const metadata = { title: "Account security" };

async function Content({
  searchParams,
}: {
  searchParams: Promise<{ required?: string }>;
}) {
  const { required } = await searchParams;
  return <SecurityContent adminRequired={required === "admin"} />;
}

export default function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ required?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="section-shell min-h-[70svh] py-12 sm:py-16">
          <div className="h-10 w-72 max-w-full animate-pulse rounded bg-[var(--border)]" />
        </main>
      }
    >
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
