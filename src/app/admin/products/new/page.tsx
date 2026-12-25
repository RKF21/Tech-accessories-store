import { Card, PageHeader } from "@/components/admin/ui";
import ProductForm from "@/components/admin/product-form";
import { listCategories } from "@/lib/admin-queries";

export const metadata = { title: "New product" };

export default async function NewProductPage() {
  const categories = await listCategories();

  return (
    <>
      <PageHeader
        title="New product"
        description="New products start as drafts, so nothing goes live by accident."
      />
      <Card className="max-w-4xl">
        <ProductForm categories={categories} />
      </Card>
    </>
  );
}
