import { describeAudit } from "@/lib/audit-format";

import { EmptyState, formatDateTime } from "./ui";

type Entry = {
  id: string;
  action: string;
  actorEmail: string;
  details: unknown;
  createdAt: Date;
};

export default function AuditTrail({ entries }: { entries: Entry[] }) {
  if (entries.length === 0) return <EmptyState>No recorded changes yet.</EmptyState>;

  return (
    <ol className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-white">
      {entries.map((entry) => (
        <li key={entry.id} className="px-5 py-3.5 text-sm">
          <p>{describeAudit(entry.action, entry.details)}</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {entry.actorEmail} · {formatDateTime(entry.createdAt)}
          </p>
        </li>
      ))}
    </ol>
  );
}
