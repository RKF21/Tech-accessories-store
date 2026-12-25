import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import { getMyOrders } from "@/lib/orders";
import { getCurrentSession } from "@/lib/auth-session";

export const metadata = {
  title: "Order cancelled",
  robots: {
    index: false,
    follow: false,
  },
};

async function CancelContent({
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
    (item) => item.orderNumber === order && item.status === "CANCELLED",
  );

  return (
    <main id="main-content" className="section-shell py-20">
      <p className="eyebrow">CHECKOUT</p>

      <h1 className="mt-3 text-4xl font-semibold">
        {found ? "Order cancelled" : "Order status"}
      </h1>

      <p className="mt-3 text-[var(--muted)]">
        {found
          ? "This order was cancelled and its reserved stock has been released."
          : "We could not find a cancelled order matching that reference."}
      </p>

      <Link href="/account/orders" className="button button-primary mt-7">
        View order history
      </Link>
    </main>
  );
}

export default function Cancel({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="section-shell py-16">
          Loading order status…
        </main>
      }
    >
      <CancelContent searchParams={searchParams} />
    </Suspense>
  );
}
