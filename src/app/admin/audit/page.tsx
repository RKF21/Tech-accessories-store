import {
  DataTable,
  EmptyState,
  PageHeader,
  Pagination,
  formatDateTime,
} from "@/components/admin/ui";
import { listAuditLogs, PAGE_SIZE, parsePage } from "@/lib/admin-queries";
import { describeAudit } from "@/lib/audit-format";

export const metadata = { title: "Audit log" };

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const page = parsePage((await searchParams).page);
  const { total, entries } = await listAuditLogs({ page });

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every sensitive change made by an administrator, newest first. Entries cannot be edited here."
      />
      {entries.length === 0 ? (
        <EmptyState>Nothing recorded yet.</EmptyState>
      ) : (
        <DataTable caption="Audit log" head={["When", "Who", "What"]}>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td className="whitespace-nowrap px-4 py-3 text-[var(--muted)]">
                {formatDateTime(entry.createdAt)}
              </td>
              <td className="px-4 py-3">{entry.actorEmail}</td>
              <td className="px-4 py-3">
                <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                  {entry.entityType}
                </span>
                {describeAudit(entry.action, entry.details)}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <Pagination
        basePath="/admin/audit"
        params={{}}
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
      />
    </>
  );
}
