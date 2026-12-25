import CategoryForm from "@/components/admin/category-form";
import { Card, PageHeader } from "@/components/admin/ui";

export const metadata = { title: "New category" };

export default function NewCategoryPage() {
  return (
    <>
      <PageHeader
        title="New category"
        description="Add a category that administrators can use when creating products."
      />
      <Card className="max-w-3xl">
        <CategoryForm />
      </Card>
    </>
  );
}
