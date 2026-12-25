import Link from "next/link";

import {
  DataTable,
  EmptyState,
  PageHeader,
  Pagination,
  first,
  oneOf,
  formatDateTime,
} from "@/components/admin/ui";
import {
  FulfillmentBadge,
  OrderStatusBadge,
  PaymentLabel,
} from "@/components/admin/status";
import { listOrders, PAGE_SIZE, parsePage } from "@/lib/admin-queries";
import { formatMoney } from "@/lib/demo-products";
import { FULFILLMENT_LABELS } from "@/lib/order-transitions";
import type { FulfillmentStatus } from "@/generated/prisma/enums";

export const metadata = { title: "Orders" };

const ORDER_STATUSES = ["PENDING_PAYMENT", "CONFIRMED", "CANCELLED"] as const;
const FULFILLMENT_STATUSES = Object.keys(FULFILLMENT_LABELS) as FulfillmentStatus[];
const selectClass =
  "rounded-xl border border-[var(--border)] bg-white px-3.5 py-2.5 text-sm";

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const q = first(query.q)?.trim();
  const status = oneOf(query.status, ORDER_STATUSES);
  const fulfillment = oneOf(query.fulfillment, FULFILLMENT_STATUSES);
  const page = parsePage(query.page);
  const { total, orders } = await listOrders({ q, status, fulfillment, page });

  return (
    <>
      <PageHeader
        title="Orders"
        description="Search by order number, customer name, phone or email."
      />

      <form className="mb-5 flex flex-wrap gap-3" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search orders"
          aria-label="Search orders"
          className="w-64 rounded-xl border border-[var(--border)] bg-white px-3.5 py-2.5 text-sm"
        />
        <select
          name="status"
          defaultValue={status ?? ""}
          aria-label="Order status"
          className={selectClass}
        >
          <option value="">Any order status</option>
          {ORDER_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value === "PENDING_PAYMENT"
                ? "Awaiting payment"
                : value.charAt(0) + value.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
        <select
          name="fulfillment"
          defaultValue={fulfillment ?? ""}
          aria-label="Fulfilment status"
          className={selectClass}
        >
          <option value="">Any fulfilment</option>
          {FULFILLMENT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {FULFILLMENT_LABELS[value]}
            </option>
          ))}
        </select>
        <button className="button button-secondary !px-5 !py-2.5 text-sm" type="submit">
          Filter
        </button>
      </form>

      {orders.length === 0 ? (
        <EmptyState>No orders match.</EmptyState>
      ) : (
        <DataTable
          caption="Orders"
          head={["Order", "Customer", "Total", "Payment", "Status", "Placed"]}
        >
          {orders.map((order) => (
            <tr key={order.id}>
              <td className="px-4 py-3 font-medium">
                <Link
                  href={`/admin/orders/${order.id}`}
                  className="text-[var(--blue)] underline-offset-4 hover:underline"
                >
                  {order.orderNumber}
                </Link>
              </td>
              <td className="px-4 py-3">{order.recipientName}</td>
              <td className="px-4 py-3">{formatMoney(order.totalTk)}</td>
              <td className="px-4 py-3">
                {order.payments[0] ? (
                  <PaymentLabel
                    method={order.payments[0].method}
                    status={order.payments[0].status}
                  />
                ) : (
                  "—"
                )}
              </td>
              <td className="px-4 py-3">
                <span className="flex flex-wrap gap-1.5">
                  <OrderStatusBadge
                    status={order.status}
                    method={order.payments[0]?.method}
                  />
                  <FulfillmentBadge status={order.fulfillmentStatus} />
                </span>
              </td>
              <td className="px-4 py-3 text-[var(--muted)]">
                {formatDateTime(order.createdAt)}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <Pagination
        basePath="/admin/orders"
        params={{ q, status, fulfillment }}
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
      />
    </>
  );
}
