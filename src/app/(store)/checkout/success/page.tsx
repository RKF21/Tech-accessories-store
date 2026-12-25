import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import { getMyOrders } from "@/lib/orders";
import { getCurrentSession } from "@/lib/auth-session";

export const metadata = {
  title: "Order confirmed",
  robots: {
    index: false,
    follow: false,
  },
};

async function SuccessContent({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const session = await getCurrentSession();

  if (!session) {
    redirect("/sign-in");
  }

  const { order } = await searchParams;
  const orders = await getMyOrders();

  const found = orders?.find(
    (item) => item.orderNumber === order && item.status === "CONFIRMED",
  );

  if (!found) {
    return (
      <main id="main-content" className="section-shell py-16">
        <h1 className="text-3xl font-semibold">Payment not confirmed</h1>

        <p className="mt-3">
          This page cannot confirm payment by itself. Check your order history for the
          server-recorded status.
        </p>

        <Link className="button button-primary mt-5" href="/account/orders">
          View orders
        </Link>
      </main>
    );
  }

  return (
    <main id="main-content" className="section-shell py-20 text-center">
      <p className="eyebrow">
        {found.payments[0]?.method === "COD"
          ? "ORDER PLACED · PAY ON DELIVERY"
          : "PAYMENT CONFIRMED"}
      </p>

      <h1 className="mt-3 text-4xl font-semibold">Your order is confirmed</h1>

      <p className="mt-3 text-[var(--muted)]">Order {found.orderNumber}</p>

      <Link href={`/account/orders/${found.id}`} className="button button-primary mt-7">
        View order details
      </Link>
    </main>
  );
}

export default function Success({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="section-shell py-16">
          Loading payment status…
        </main>
      }
    >
      <SuccessContent searchParams={searchParams} />
    </Suspense>
  );
}
