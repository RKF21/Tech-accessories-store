import Link from "next/link";

import CategoryActions from "@/components/admin/category-actions";
import { Badge, DataTable, EmptyState, first, PageHeader } from "@/components/admin/ui";
import { listAdminCategories } from "@/lib/admin-queries";

export const metadata = { title: "Categories" };

type CategoriesPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminCategoriesPage({ searchParams }: CategoriesPageProps) {
  const [categories, params] = await Promise.all([listAdminCategories(), searchParams]);
  const created = first(params.created) === "1";
  const deleted = first(params.deleted) === "1";

  return (
    <>
      <PageHeader
        title="Categories"
        description="Create and manage the categories used to organize your products."
        action={
          <Link href="/admin/categories/new" className="button button-primary">
            Create category
          </Link>
        }
      />

      {created && (
        <p
          role="status"
          className="mb-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          Category created.
        </p>
      )}
      {deleted && (
        <p
          role="status"
          className="mb-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          Category deleted.
        </p>
      )}

      {categories.length === 0 ? (
        <EmptyState>No categories yet. Create one to organize your products.</EmptyState>
      ) : (
        <DataTable
          caption="Product categories"
          head={["Category", "URL slug", "Products", "Visibility", "Actions"]}
        >
          {categories.map((category) => (
            <tr key={category.id}>
              <td className="px-4 py-3">
                <Link
                  href={`/admin/categories/${category.id}`}
                  className="font-medium text-[var(--blue)] underline-offset-4 hover:underline"
                >
                  {category.name}
                </Link>
                {category.description && (
                  <p className="mt-1 max-w-sm text-xs text-[var(--muted)]">
                    {category.description}
                  </p>
                )}
              </td>
              <td className="px-4 py-3 text-[var(--muted)]">{category.slug}</td>
              <td className="px-4 py-3 tabular-nums">{category._count.products}</td>
              <td className="px-4 py-3">
                <Badge tone={category.isActive ? "good" : "neutral"}>
                  {category.isActive ? "Active" : "Archived"}
                </Badge>
              </td>
              <td className="px-4 py-3 text-right">
                <CategoryActions
                  categoryId={category.id}
                  categoryName={category.name}
                  isActive={category.isActive}
                  productCount={category._count.products}
                />
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </>
  );
}
