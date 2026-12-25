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
import { listProducts, PAGE_SIZE, parsePage } from "@/lib/admin-queries";
import { formatMoney } from "@/lib/demo-products";
import { PRODUCT_STATUSES } from "@/lib/product-validation";

export const metadata = { title: "Products" };

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const justDeleted = first(query.deleted) === "1";
  const q = first(query.q)?.trim();
  const status = oneOf(query.status, PRODUCT_STATUSES);
  const page = parsePage(query.page);
  const { total, products } = await listProducts({ q, status, page });

  return (
    <>
      <PageHeader
        title="Products"
        description="Create and edit what the store sells. Archive instead of deleting, so order history stays intact."
        action={
          <Link href="/admin/products/new" className="button button-primary">
            New product
          </Link>
        }
      />

      {justDeleted && (
        <p
          role="status"
          className="mb-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          The product was permanently deleted. The deletion is recorded in the audit log.
        </p>
      )}

      <form className="mb-5 flex flex-wrap gap-3" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search name, SKU or slug"
          aria-label="Search products"
          className="w-64 rounded-xl border border-[var(--border)] bg-white px-3.5 py-2.5 text-sm"
        />
        <select
          name="status"
          defaultValue={status ?? ""}
          aria-label="Filter by status"
          className="rounded-xl border border-[var(--border)] bg-white px-3.5 py-2.5 text-sm"
        >
          <option value="">All statuses</option>
          {PRODUCT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value.charAt(0) + value.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
        <button className="button button-secondary !px-5 !py-2.5 text-sm" type="submit">
          Filter
        </button>
      </form>

      {products.length === 0 ? (
        <EmptyState>No products match.</EmptyState>
      ) : (
        <DataTable
          caption="Products"
          head={["Product", "SKU", "Category", "Price", "Stock", "Status", ""]}
        >
          {products.map((product) => (
            <tr key={product.id}>
              <td className="px-4 py-3 font-medium">
                <Link
                  href={`/admin/products/${product.id}`}
                  className="text-[var(--blue)] underline-offset-4 hover:underline"
                >
                  {product.name}
                </Link>
                {product.isFeatured && (
                  <span className="ml-2 text-xs text-[var(--muted)]">★ featured</span>
                )}
              </td>
              <td className="px-4 py-3 text-[var(--muted)]">{product.sku}</td>
              <td className="px-4 py-3">{product.category.name}</td>
              <td className="px-4 py-3">{formatMoney(product.priceTk)}</td>
              <td className="px-4 py-3">{product.stockQuantity}</td>
              <td className="px-4 py-3">
                <ProductStatusBadge status={product.status} />
              </td>
              <td className="px-4 py-3 text-right">
                <Link
                  href={`/admin/products/${product.id}`}
                  aria-label={`Edit ${product.name}`}
                  className="button button-secondary !px-4 !py-1.5 text-sm"
                >
                  Edit
                </Link>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <Pagination
        basePath="/admin/products"
        params={{ q, status }}
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
      />
    </>
  );
}
