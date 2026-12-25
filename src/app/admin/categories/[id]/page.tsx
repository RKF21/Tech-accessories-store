import { notFound } from "next/navigation";

import CategoryActions from "@/components/admin/category-actions";
import CategoryForm from "@/components/admin/category-form";
import { Badge, Card, PageHeader } from "@/components/admin/ui";
import { getCategoryForEdit } from "@/lib/admin-queries";

export const metadata = { title: "Edit category" };

export default async function EditCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const category = await getCategoryForEdit(id);
  if (!category) notFound();

  return (
    <>
      <PageHeader
        title={category.name}
        description={
          "Update the name or description. The URL slug changes only when you edit it directly."
        }
      />
      <Card className="mb-8 max-w-3xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--muted)]">Visibility</span>
          <Badge tone={category.isActive ? "good" : "neutral"}>
            {category.isActive ? "Active" : "Archived"}
          </Badge>
        </div>
        <CategoryForm category={category} />
      </Card>
      <Card className="max-w-3xl">
        <h2 className="font-semibold">Category actions</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {category._count.products} product(s) currently use this category.
        </p>
        <div className="mt-4">
          <CategoryActions
            categoryId={category.id}
            categoryName={category.name}
            isActive={category.isActive}
            productCount={category._count.products}
          />
        </div>
      </Card>
    </>
  );
}
