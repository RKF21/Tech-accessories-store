import Link from "next/link";
import { notFound } from "next/navigation";

import AuditTrail from "@/components/admin/audit-trail";
import CourierPanel from "@/components/admin/courier-panel";
import FulfillmentPanel from "@/components/admin/fulfillment-panel";
import {
  FulfillmentBadge,
  OrderStatusBadge,
  PaymentLabel,
} from "@/components/admin/status";
import { Card, PageHeader, formatDateTime } from "@/components/admin/ui";
import { getAdminOrder } from "@/lib/admin-queries";
import { COURIER_LABELS, getCourierProvider } from "@/lib/courier";
import { formatMoney } from "@/lib/demo-products";
import { nextFulfillmentStatuses } from "@/lib/order-transitions";

export const metadata = { title: "Order" };

export default async function AdminOrderPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const data = await getAdminOrder(orderId);
  if (!data) notFound();

  const { order, history } = data;
  const canUpdate = order.status === "CONFIRMED";
  const courier = getCourierProvider();
  const refundFlag = history.some((entry) =>
    ["payment.duplicate", "payment.after_cancellation", "payment.mismatch"].includes(
      entry.action,
    ),
  );
  const next = canUpdate ? nextFulfillmentStatuses(order.fulfillmentStatus) : [];

  return (
    <>
      <PageHeader
        title={order.orderNumber}
        description={`Placed ${formatDateTime(order.createdAt)} by ${order.user.name} (${order.user.email})`}
        action={
          <Link href="/admin/orders" className="button button-secondary">
            All orders
          </Link>
        }
      />

      {refundFlag && (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm leading-6 text-red-900"
        >
          <strong>Payment needs attention.</strong> The gateway reported money for this
          order that could not be applied normally (a duplicate, a late payment or a
          different amount). See the history below and check the payment in your
          SSLCOMMERZ merchant panel; a refund may be due.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="grid gap-6">
          <Card>
            <h2 className="font-semibold">Items</h2>
            <ul className="mt-4 divide-y divide-[var(--border)] text-sm">
              {order.items.map((item) => (
                <li key={item.id} className="flex justify-between gap-4 py-3">
                  <span>
                    {item.productNameSnapshot} × {item.quantity}
                    <span className="block text-xs text-[var(--muted)]">
                      {item.skuSnapshot}
                    </span>
                  </span>
                  <span>{formatMoney(item.lineTotalTk)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 grid gap-2 border-t border-[var(--border)] pt-4 text-sm">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd>{formatMoney(order.subtotalTk)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Delivery ({order.deliveryNameSnapshot})</dt>
                <dd>{formatMoney(order.deliveryFeeTk)}</dd>
              </div>
              <div className="flex justify-between text-base font-semibold">
                <dt>Total</dt>
                <dd>{formatMoney(order.totalTk)}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="font-semibold">Deliver to</h2>
            <address className="mt-3 text-sm not-italic leading-6">
              {order.recipientName}
              <br />
              <a href={`tel:${order.phone}`} className="text-[var(--blue)] underline">
                {order.phone}
              </a>
              <br />
              {order.addressLine1}
              {order.addressLine2 && <>, {order.addressLine2}</>}
              <br />
              {order.area}, {order.city}
              {order.postalCode && <> {order.postalCode}</>}
            </address>
          </Card>

          <div>
            <h2 className="mb-3 text-lg font-semibold">History</h2>
            <AuditTrail entries={history} />
          </div>
        </div>

        <div className="grid h-fit gap-6">
          <Card>
            <h2 className="font-semibold">Status</h2>
            <p className="mt-3 flex flex-wrap gap-1.5">
              <OrderStatusBadge
                status={order.status}
                method={order.payments[0]?.method}
              />
              <FulfillmentBadge status={order.fulfillmentStatus} />
            </p>
            <ul className="mt-3 grid gap-1 text-sm text-[var(--muted)]">
              {order.payments.map((payment) => (
                <li key={payment.id}>
                  <PaymentLabel method={payment.method} status={payment.status} />
                </li>
              ))}
            </ul>
            {!canUpdate && (
              <p className="mt-4 text-sm text-[var(--muted)]">
                {order.status === "PENDING_PAYMENT"
                  ? order.payments[0]?.method === "COD"
                    ? "Waiting for the customer to confirm with the code sent to their phone. It expires automatically if they don't."
                    : "Waiting for the customer to pay. It expires automatically if they don't."
                  : "This order is cancelled."}
              </p>
            )}
          </Card>

          {canUpdate && courier && (
            <Card>
              <h2 className="mb-4 font-semibold">Courier</h2>
              <CourierPanel
                orderId={order.id}
                providerLabel={COURIER_LABELS[courier.id] ?? courier.label}
                shipment={order.shipment}
                canBook={order.fulfillmentStatus === "PROCESSING" && !order.shipment}
                hint={
                  order.fulfillmentStatus === "UNFULFILLED"
                    ? "Start processing the order first, then book a courier."
                    : "A courier can be booked while the order is being processed."
                }
              />
            </Card>
          )}

          {canUpdate && (
            <Card>
              <h2 className="mb-4 font-semibold">Update fulfilment</h2>
              <FulfillmentPanel orderId={order.id} next={next} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
