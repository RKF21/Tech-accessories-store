"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  FieldError,
  formError,
  formSuccess,
  UserFacingError,
  type FormState,
} from "@/lib/action-result";
import {
  adjustStock,
  createProduct,
  deleteProduct,
  updateProduct,
} from "@/lib/admin-products";
import { getAdminUser } from "@/lib/admin-auth";
import { expireProductCache } from "@/lib/product-cache";
import { getImageStorage, isStorageConfigured } from "@/lib/storage";
import {
  parseProductCreate,
  parseProductUpdate,
  stockAdjustmentSchema,
} from "@/lib/product-validation";

const FIX_FIELDS = "Please fix the highlighted fields.";
const NOT_ALLOWED = formError("You don't have permission to do that.");

function toFormError(error: unknown): FormState {
  if (error instanceof FieldError)
    return formError(error.message, { [error.field]: error.message });
  if (error instanceof UserFacingError) return formError(error.message);
  throw error;
}

/** Create (no `id` field) or update (with `id`) a product. */
export async function saveProduct(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return NOT_ALLOWED;

  const raw = Object.fromEntries(formData);
  const productId = typeof raw.id === "string" && raw.id ? raw.id : null;

  if (productId) {
    const parsed = parseProductUpdate(raw);
    if (!parsed.ok) return formError(FIX_FIELDS, parsed.fieldErrors);
    try {
      const result = await updateProduct(admin, productId, parsed.data);
      expireProductCache(result.slug, result.previousSlug);
    } catch (error) {
      return toFormError(error);
    }
    revalidatePath("/admin", "layout");
    return formSuccess("Product saved.");
  }

  const parsed = parseProductCreate(raw);
  if (!parsed.ok) return formError(FIX_FIELDS, parsed.fieldErrors);

  let created: { id: string; slug: string };
  try {
    created = await createProduct(admin, parsed.data);
  } catch (error) {
    return toFormError(error);
  }
  expireProductCache(created.slug);
  revalidatePath("/admin", "layout");
  redirect(`/admin/products/${created.id}?created=1`);
}

export async function adjustStockAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return NOT_ALLOWED;

  const parsed = stockAdjustmentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues)
      fieldErrors[String(issue.path[0])] ??= issue.message;
    return formError("Check the highlighted fields.", fieldErrors);
  }

  try {
    const result = await adjustStock(admin, parsed.data);
    revalidatePath("/admin", "layout");
    return formSuccess(`Stock is now ${result.stockQuantity}.`);
  } catch (error) {
    return toFormError(error);
  }
}

/** Permanently delete an archived product, then return to the product list. */
export async function deleteProductAction(productId: string): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return NOT_ALLOWED;
  if (typeof productId !== "string" || productId.length === 0 || productId.length > 100) {
    return formError("Invalid product.");
  }

  try {
    const { slug } = await deleteProduct(
      admin,
      isStorageConfigured() ? getImageStorage() : null,
      productId,
    );
    expireProductCache(slug);
  } catch (error) {
    return toFormError(error);
  }
  revalidatePath("/admin", "layout");
  redirect("/admin/products?deleted=1");
}
