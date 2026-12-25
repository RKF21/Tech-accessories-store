import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import AdminNav from "@/components/admin/admin-nav";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | NEXORA Admin" },
  robots: { index: false, follow: false },
};

async function AdminShell({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();

  return (
    <>
      <header className="bg-[var(--navy)] text-white">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            href="/admin"
            className="text-sm font-semibold tracking-[0.2em] whitespace-nowrap"
          >
            NEXORA <span className="text-[var(--cyan)]">ADMIN</span>
          </Link>

          <div className="flex items-center gap-4 text-xs text-white/70 md:order-3">
            <span className="hidden max-w-48 truncate sm:inline">{admin.email}</span>
            <Link
              href="/"
              className="rounded-md whitespace-nowrap underline-offset-4 hover:text-white hover:underline"
            >
              View store
            </Link>
          </div>

          {/* Own row on phones; min-w-0 lets the links scroll instead of widening the page. */}
          <div className="order-last w-full min-w-0 md:order-2 md:w-auto">
            <AdminNav />
          </div>
        </div>
      </header>
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
      >
        {children}
      </main>
    </>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh bg-[var(--surface)]">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <Suspense
        fallback={
          <p role="status" className="p-8 text-sm text-[var(--muted)]">
            Loading admin…
          </p>
        }
      >
        <AdminShell>{children}</AdminShell>
      </Suspense>
    </div>
  );
}
