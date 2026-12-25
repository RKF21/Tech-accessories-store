import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { COURIER_LABELS } from "@/lib/courier";
import { orderStatusLabel } from "@/lib/order-labels";
import { getMyOrder } from "@/lib/orders";
import { getCurrentSession } from "@/lib/auth-session";

export const metadata = {
  title: "Order details",
  robots: {
    index: false,
    follow: false,
  },
};

async function Content({ params }: { params: Promise<{ orderId: string }> }) {
  // Runtime params are accessed inside the Suspense boundary.
  const { orderId } = await params;

  const session = await getCurrentSession();

  if (!session) {
    redirect("/sign-in");
  }

  const order = await getMyOrder(orderId);

  if (!order) {
    notFound();
  }

  const money = (amount: number) => `৳${new Intl.NumberFormat("en-BD").format(amount)}`;

  return (
    <main id="main-content" className="section-shell min-h-[65svh] py-12">
      <Link href="/account/orders" className="text-sm underline">
        ← All orders
      </Link>

      <p className="eyebrow mt-7">ORDER DETAILS</p>

      <h1 className="mt-2 text-3xl font-semibold">{order.orderNumber}</h1>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--muted)]">
        <p>Order: {orderStatusLabel(order.status, order.payments[0]?.method)}</p>
        <p>Fulfilment: {order.fulfillmentStatus.replaceAll("_", " ")}</p>
        {order.shipment?.status === "BOOKED" && order.shipment.trackingCode && (
          <p>
            Courier: {COURIER_LABELS[order.shipment.provider] ?? order.shipment.provider}{" "}
            · Tracking code:{" "}
            <span className="font-mono">{order.shipment.trackingCode}</span>
          </p>
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="rounded-3xl border border-[var(--border)] bg-white p-6">
          <h2 className="text-xl font-semibold">Items</h2>

          {order.items.map((item) => (
            <div
              key={item.id}
              className="flex justify-between gap-4 border-b border-[var(--border)] py-4 text-sm"
            >
              <span>
                {item.productNameSnapshot} × {item.quantity}
              </span>

              <strong>{money(item.lineTotalTk)}</strong>
            </div>
          ))}

          <div className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <strong>{money(order.subtotalTk)}</strong>
            </div>

            <div className="flex justify-between">
              <span>{order.deliveryNameSnapshot}</span>
              <strong>{money(order.deliveryFeeTk)}</strong>
            </div>

            <div className="flex justify-between border-t pt-3 text-base">
              <strong>Total</strong>
              <strong>{money(order.totalTk)}</strong>
            </div>
          </div>
        </section>

        <aside className="h-fit rounded-3xl border border-[var(--border)] bg-white p-6">
          <h2 className="text-xl font-semibold">Delivery details</h2>

          <p className="mt-4 text-sm leading-6">
            {order.recipientName}
            <br />
            {order.phone}
            <br />
            {order.addressLine1}
            {order.addressLine2 ? `, ${order.addressLine2}` : ""}
            <br />
            {order.area}, {order.city} {order.postalCode ?? ""}
          </p>

          <p className="mt-5 text-sm">
            Payment: {(order.payments[0]?.status ?? "PENDING").replaceAll("_", " ")}
          </p>
          <p className="mt-2 text-sm">
            Method: {order.payments[0]?.method.replaceAll("_", " ") ?? "Not recorded"}
          </p>
        </aside>
      </div>
    </main>
  );
}

export default function OrderDetail({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="section-shell py-16">
          Loading order…
        </main>
      }
    >
      <Content params={params} />
    </Suspense>
  );
}
