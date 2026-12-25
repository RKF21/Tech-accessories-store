import Link from "next/link";

import RetryEmailButton from "@/components/admin/retry-email-button";
import {
  Badge,
  DataTable,
  EmptyState,
  PageHeader,
  Pagination,
  formatDateTime,
} from "@/components/admin/ui";
import { listEmails, PAGE_SIZE, parsePage } from "@/lib/admin-queries";

export const metadata = { title: "Emails" };

const KIND_LABELS = {
  ORDER_CONFIRMED: "Order confirmed",
  ORDER_SHIPPED: "Order shipped",
  ORDER_DELIVERED: "Order delivered",
  ORDER_CANCELLED: "Order cancelled",
} as const;

const STATUS_TONE = { PENDING: "warn", SENT: "good", FAILED: "bad" } as const;

export default async function AdminEmailsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const page = parsePage((await searchParams).page);
  const { total, emails } = await listEmails({ page });

  return (
    <>
      <PageHeader
        title="Emails"
        description="Order emails are queued with the order change and retried automatically. Failed emails stay here until you retry them. With Resend's test sender, only your own address can receive mail."
      />
      {emails.length === 0 ? (
        <EmptyState>No emails yet.</EmptyState>
      ) : (
        <DataTable
          caption="Order emails"
          head={["Order", "Email", "Status", "Detail", "Queued"]}
        >
          {emails.map((email) => (
            <tr key={email.id} className="align-top">
              <td className="px-4 py-3 font-medium">
                <Link
                  href={`/admin/orders/${email.order.id}`}
                  className="text-[var(--blue)] underline-offset-4 hover:underline"
                >
                  {email.order.orderNumber}
                </Link>
              </td>
              <td className="px-4 py-3">
                {KIND_LABELS[email.kind]}
                <p className="text-xs text-[var(--muted)]">{email.toEmail}</p>
              </td>
              <td className="px-4 py-3">
                <Badge tone={STATUS_TONE[email.status]}>
                  {email.status.toLowerCase()}
                </Badge>
              </td>
              <td className="max-w-xs px-4 py-3 text-xs text-[var(--muted)]">
                {email.status === "SENT" && email.sentAt
                  ? `Sent ${formatDateTime(email.sentAt)}`
                  : `${email.attempts} attempt${email.attempts === 1 ? "" : "s"}${email.lastError ? ` · ${email.lastError}` : ""}`}
                {email.status === "FAILED" && (
                  <p className="mt-1.5">
                    <RetryEmailButton id={email.id} />
                  </p>
                )}
              </td>
              <td className="px-4 py-3 text-[var(--muted)]">
                {formatDateTime(email.createdAt)}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <Pagination
        basePath="/admin/emails"
        params={{}}
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
      />
    </>
  );
}
