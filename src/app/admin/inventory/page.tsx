import Link from "next/link";

import {
  DataTable,
  EmptyState,
  PageHeader,
  Pagination,
  first,
  oneOf,
} from "@/components/admin/ui";
import { ProductStatusBadge } from "@/components/admin/status";
import StockForm from "@/components/admin/stock-form";
import {
  LOW_STOCK_THRESHOLD,
  listInventory,
  PAGE_SIZE,
  parsePage,
  type StockFilter,
} from "@/lib/admin-queries";

export const metadata = { title: "Inventory" };

const FILTERS: { value: StockFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "low", label: `Low (≤ ${LOW_STOCK_THRESHOLD})` },
  { value: "out", label: "Out of stock" },
];

export default async function AdminInventoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const filter = oneOf(query.filter, ["all", "low", "out"] as const) ?? "all";
  const q = first(query.q)?.trim();
  const page = parsePage(query.page);
  const { total, products } = await listInventory({ filter, q, page });

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Adjust stock by a relative amount (for example +10 for a delivery, -2 for damaged items). Every change is logged with its reason and is safe while customers are buying."
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <nav
          aria-label="Stock filter"
          className="flex gap-1 rounded-xl bg-white p-1 ring-1 ring-[var(--border)]"
        >
          {FILTERS.map(({ value, label }) => (
            <Link
              key={value}
              href={
                value === "all" ? "/admin/inventory" : `/admin/inventory?filter=${value}`
              }
              aria-current={filter === value ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm ${filter === value ? "bg-[var(--navy)] text-white" : "text-[var(--muted)] hover:text-[var(--text)]"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <form role="search" className="flex gap-2">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="Search name or SKU"
            aria-label="Search inventory"
            className="w-56 rounded-xl border border-[var(--border)] bg-white px-3.5 py-2 text-sm"
          />
          <button type="submit" className="button button-secondary !px-4 !py-2 text-sm">
            Search
          </button>
        </form>
      </div>

      {products.length === 0 ? (
        <EmptyState>No products match this view.</EmptyState>
      ) : (
        <DataTable
          caption="Inventory"
          head={["Product", "Status", "In stock", "Adjust stock"]}
        >
          {products.map((product) => (
            <tr key={product.id} className="align-top">
              <td className="px-4 py-3">
                <Link
                  href={`/admin/products/${product.id}`}
                  className="font-medium text-[var(--blue)] underline-offset-4 hover:underline"
                >
                  {product.name}
                </Link>
                <p className="text-xs text-[var(--muted)]">{product.sku}</p>
              </td>
              <td className="px-4 py-3">
                <ProductStatusBadge status={product.status} />
              </td>
              <td
                className={`px-4 py-3 text-lg font-semibold ${product.stockQuantity === 0 ? "text-red-700" : product.stockQuantity <= LOW_STOCK_THRESHOLD ? "text-amber-700" : ""}`}
              >
                {product.stockQuantity}
              </td>
              <td className="px-4 py-3">
                <StockForm productId={product.id} name={product.name} />
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <Pagination
        basePath="/admin/inventory"
        params={{ filter: filter === "all" ? undefined : filter, q }}
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
      />
    </>
  );
}
