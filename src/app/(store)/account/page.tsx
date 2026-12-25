import { Suspense } from "react";

import AccountContent from "@/components/account/account-content";

function AccountLoading() {
  return (
    <main id="main-content" className="section-shell min-h-[70svh] py-12 sm:py-16">
      <div className="h-4 w-48 animate-pulse rounded bg-[var(--border)]" />

      <div className="mt-5 h-10 w-72 max-w-full animate-pulse rounded bg-[var(--border)]" />

      <div className="mt-3 h-5 w-56 max-w-full animate-pulse rounded bg-[var(--border)]" />

      <div className="mt-8 h-56 w-full max-w-2xl animate-pulse rounded-3xl bg-[var(--border)]" />
    </main>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <AccountContent />
    </Suspense>
  );
}
