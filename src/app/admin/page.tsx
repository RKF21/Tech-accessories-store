import Link from "next/link";

import {
  Badge,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  formatDateTime,
} from "@/components/admin/ui";
import { FulfillmentBadge, OrderStatusBadge } from "@/components/admin/status";
import { getDashboard, LOW_STOCK_THRESHOLD } from "@/lib/admin-queries";
import { formatMoney } from "@/lib/demo-products";
import { getIntegrationStatus } from "@/lib/integrations";

function Stat({
  label,
  value,
  href,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  href?: string;
  tone?: "default" | "alert";
}) {
  const body = (
    <>
      <p className="text-sm text-[var(--muted)]">{label}</p>
      <p
        className={`mt-2 text-3xl font-semibold ${tone === "alert" ? "text-amber-700" : ""}`}
      >
        {value}
      </p>
    </>
  );
  return href ? (
    <Link
      href={href}
      className="block rounded-2xl border border-[var(--border)] bg-white p-5 transition hover:border-[var(--blue)]"
    >
      {body}
    </Link>
  ) : (
    <div className="rounded-2xl border border-[var(--border)] bg-white p-5">{body}</div>
  );
}

export default async function AdminDashboardPage() {
  const data = await getDashboard();
  // Shown only while something is not set up; a fully configured store shows nothing.
  const attention = getIntegrationStatus().filter((item) => item.state !== "on");

  return (
    <>
      <PageHeader title="Dashboard" description="What needs attention right now." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Awaiting processing"
          value={data.awaitingProcessing}
          href="/admin/orders?fulfillment=UNFULFILLED&status=CONFIRMED"
          tone={data.awaitingProcessing > 0 ? "alert" : "default"}
        />
        <Stat
          label="Processing"
          value={data.processing}
          href="/admin/orders?fulfillment=PROCESSING"
        />
        <Stat
          label="Out for delivery"
          value={data.shipped}
          href="/admin/orders?fulfillment=SHIPPED"
        />
        <Stat
          label="Awaiting online payment"
          value={data.awaitingPayment}
          href="/admin/orders?status=PENDING_PAYMENT"
        />
        <Stat
          label={`Low stock (≤ ${LOW_STOCK_THRESHOLD})`}
          value={data.lowStock}
          href="/admin/inventory?filter=low"
          tone={data.lowStock > 0 ? "alert" : "default"}
        />
        <Stat
          label="Failed emails"
          value={data.emailsFailed}
          href="/admin/emails"
          tone={data.emailsFailed > 0 ? "alert" : "default"}
        />
        <Stat
          label="Out of stock"
          value={data.outOfStock}
          href="/admin/inventory?filter=out"
          tone={data.outOfStock > 0 ? "alert" : "default"}
        />
        <Stat label="Confirmed orders · 30 days" value={data.last30Days.orders} />
        <Stat
          label="Confirmed order value · 30 days"
          value={formatMoney(data.last30Days.valueTk)}
        />
      </div>
      <p className="mt-3 text-xs text-[var(--muted)]">
        Order value counts confirmed orders, including cash-on-delivery orders not yet
        collected. It is not a statement of money received.
      </p>

      <h2 className="mb-4 mt-10 text-lg font-semibold">Latest orders</h2>
      {data.recentOrders.length === 0 ? (
        <EmptyState>No orders yet.</EmptyState>
      ) : (
        <DataTable
          caption="Latest orders"
          head={["Order", "Customer", "Total", "Status", "Placed"]}
        >
          {data.recentOrders.map((order) => (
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
      {attention.length > 0 && (
        <>
          <h2 className="mt-10 mb-4 text-lg font-semibold">Needs attention</h2>
          <Card>
            <ul className="divide-y divide-[var(--border)]">
              {attention.map((item) => (
                <li
                  key={item.name}
                  className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-medium">{item.name}</p>
                    <p className="text-xs text-[var(--muted)]">{item.detail}</p>
                  </div>
                  <Badge tone={item.state === "warn" ? "bad" : "neutral"}>
                    {item.state === "warn" ? "Check" : "Off"}
                  </Badge>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <Card className="mt-6">
        <h2 className="font-semibold">Security reminder</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Administrator accounts can change prices and orders. Use a unique strong
          password, never share the account, and sign out on shared computers.
        </p>
      </Card>
    </>
  );
}
