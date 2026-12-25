import { notFound } from "next/navigation";

import { Card, PageHeader } from "@/components/admin/ui";
import AuditTrail from "@/components/admin/audit-trail";
import DeleteProductButton from "@/components/admin/delete-product-button";
import ProductForm from "@/components/admin/product-form";
import ProductImages from "@/components/admin/product-images";
import {
  getProductDeleteImpact,
  getProductForEdit,
  listCategories,
} from "@/lib/admin-queries";
import { isStorageConfigured, publicImageUrl } from "@/lib/storage";

export const metadata = { title: "Edit product" };

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const [{ id }, { created }] = await Promise.all([params, searchParams]);
  const [data, impact] = await Promise.all([
    getProductForEdit(id),
    getProductDeleteImpact(id),
  ]);
  if (!data) notFound();

  // An archived category stays listed only if this product already uses it.
  const categories = await listCategories(data.product.categoryId);

  const { product, images, history } = data;
  const adminImages = images.flatMap((image) => {
    const src = publicImageUrl(image.path);
    return src ? [{ id: image.id, src, alt: image.alt }] : [];
  });
  return (
    <>
      <PageHeader title={product.name} description={`/products/${product.slug}`} />
      {created && (
        <p
          role="status"
          className="mb-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          Product created as {product.status.toLowerCase()}. Set it to Active when it is
          ready to sell.
        </p>
      )}
      <Card className="max-w-4xl">
        <ProductForm categories={categories} product={product} />
      </Card>
      <h2 className="mb-3 mt-10 text-lg font-semibold">Images</h2>
      <Card className="max-w-4xl">
        <ProductImages
          productId={product.id}
          images={adminImages}
          storageReady={isStorageConfigured()}
        />
      </Card>

      <h2 className="mb-3 mt-10 text-lg font-semibold text-red-700">Danger zone</h2>
      <Card className="max-w-4xl border-red-200">
        <DeleteProductButton
          productId={product.id}
          productName={product.name}
          status={product.status}
          impact={impact}
        />
      </Card>

      <h2 className="mb-3 mt-10 text-lg font-semibold">History</h2>
      <AuditTrail entries={history} />
    </>
  );
}
