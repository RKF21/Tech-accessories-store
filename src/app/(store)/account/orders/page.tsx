import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentSession } from "@/lib/auth-session";
import { orderStatusLabel } from "@/lib/order-labels";
import { getMyOrders } from "@/lib/orders";
export const metadata = { title: "Your orders", robots: { index: false, follow: false } };
async function Content() {
  const s = await getCurrentSession();
  if (!s) redirect("/sign-in?next=%2Faccount%2Forders");
  const orders = await getMyOrders();
  return (
    <main id="main-content" className="section-shell min-h-[65svh] py-12">
      <Link href="/account" className="text-sm underline">
        ← Account
      </Link>
      <p className="eyebrow mt-7">YOUR PURCHASES</p>
      <h1 className="mt-2 text-4xl font-semibold">Order history</h1>
      {!orders?.length ? (
        <section className="mt-8 rounded-3xl border border-[var(--border)] bg-white p-8">
          <h2 className="text-xl font-semibold">No orders yet</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Your completed and pending orders will appear here.
          </p>
          <Link href="/products" className="button button-primary mt-5">
            Explore products
          </Link>
        </section>
      ) : (
        <div className="mt-8 space-y-4">
          {orders.map((o) => (
            <Link
              key={o.id}
              href={`/account/orders/${o.id}`}
              className="block rounded-2xl border border-[var(--border)] bg-white p-5 transition hover:border-[var(--blue)]"
            >
              <div className="flex flex-wrap justify-between gap-3">
                <strong>{o.orderNumber}</strong>
                <span className="text-sm">
                  {orderStatusLabel(o.status, o.payments[0]?.method)} ·{" "}
                  {o.fulfillmentStatus.replaceAll("_", " ")}
                </span>
              </div>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {o.items.length} item line(s) ·{" "}
                {new Intl.DateTimeFormat("en-BD", { dateStyle: "medium" }).format(
                  o.createdAt,
                )}
              </p>
              <strong className="mt-3 block">
                ৳{new Intl.NumberFormat("en-BD").format(o.totalTk)}
              </strong>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="section-shell py-16">
          Loading orders…
        </main>
      }
    >
      <Content />
    </Suspense>
  );
}
