import Link from "next/link";
import { redirect } from "next/navigation";

import TwoFactorSetup from "@/components/account/two-factor-setup";
import { getAdminAccess } from "@/lib/admin-users";
import { getCurrentSession } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";

export default async function SecurityContent({
  adminRequired,
}: {
  adminRequired: boolean;
}) {
  const session = await getCurrentSession();
  if (!session?.user?.id) redirect("/sign-in?next=%2Faccount%2Fsecurity");

  const [user, access] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { twoFactorEnabled: true },
    }),
    getAdminAccess(session.user.id),
  ]);

  return (
    <main id="main-content" className="section-shell min-h-[70svh] py-12 sm:py-16">
      <p className="eyebrow mb-3">YOUR NEXORA ACCOUNT</p>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Account security
      </h1>
      <p className="mt-2 text-sm text-[var(--muted)]">{session.user.email}</p>

      {(adminRequired || access.status === "needs_two_factor") && (
        <p
          role="status"
          className="mt-6 max-w-2xl rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6"
        >
          Administrator accounts must use two-step verification. Set it up below to open
          the admin area.
        </p>
      )}

      <section className="mt-8 w-full max-w-2xl rounded-3xl border border-[var(--border)] bg-[var(--white)] p-6 shadow-lg shadow-black/5 sm:p-8">
        <h2 className="text-xl font-semibold tracking-tight">Two-step verification</h2>
        <div className="mt-5">
          <TwoFactorSetup enabled={Boolean(user?.twoFactorEnabled)} />
        </div>
      </section>

      <Link
        href="/account"
        className="mt-8 inline-block text-sm text-[var(--muted)] hover:text-[var(--text)]"
      >
        ← Back to your account
      </Link>
    </main>
  );
}
