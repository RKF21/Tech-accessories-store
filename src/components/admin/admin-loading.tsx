/** Placeholder shown while an admin page's data loads (used by each `loading.tsx`). */
export default function AdminLoading() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div className="mb-8 h-9 w-56 animate-pulse rounded-lg bg-[var(--border)]" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="h-24 animate-pulse rounded-2xl bg-[var(--border)]"
          />
        ))}
      </div>
      <div className="mt-8 h-64 animate-pulse rounded-2xl bg-[var(--border)]" />
    </div>
  );
}
