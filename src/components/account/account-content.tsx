import Link from "next/link";
import { redirect } from "next/navigation";

import AddressManager from "@/components/account/address-manager";
import SignOutButton from "@/components/auth/sign-out-button";
import { getAdminAccess } from "@/lib/admin-users";
import { getCurrentSession } from "@/lib/auth-session";
import { getSavedAddressesForUser } from "@/lib/addresses";

export default async function AccountContent() {
  const session = await getCurrentSession();

  if (!session?.user?.id) {
    redirect("/sign-in?next=%2Faccount");
  }

  const [addresses, admin] = await Promise.all([
    getSavedAddressesForUser(session.user.id),
    getAdminAccess(session.user.id),
  ]);

  return (
    <main id="main-content" className="section-shell min-h-[70svh] py-12 sm:py-16">
      <p className="eyebrow mb-3">YOUR NEXORA ACCOUNT</p>

      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Welcome, {session.user.name}.
      </h1>

      <p className="mt-2 text-sm text-[var(--muted)]">{session.user.email}</p>

      <section className="mt-8 w-full max-w-4xl rounded-3xl border border-[var(--border)] bg-[var(--white)] p-6 shadow-lg shadow-black/5 sm:p-8">
        <h2 className="text-xl font-semibold tracking-tight">Account overview</h2>

        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          Manage your purchases and delivery preferences from one place.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link className="button button-primary" href="/account/orders">
            Order history
          </Link>
          <Link className="button button-secondary" href="/products">
            Continue shopping
          </Link>
          <Link className="button button-secondary" href="/account/security">
            {admin.status === "needs_two_factor"
              ? "Set up two-step verification"
              : "Security"}
          </Link>
          {admin.status === "admin" && (
            <Link className="button button-secondary" href="/admin">
              Admin dashboard
            </Link>
          )}
          <SignOutButton />
        </div>
      </section>

      <AddressManager addresses={addresses} />
    </main>
  );
}
