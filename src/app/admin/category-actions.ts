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
  createCategory,
  deleteCategory,
  setCategoryActive,
  updateCategory,
} from "@/lib/admin-categories";
import { getAdminUser } from "@/lib/admin-auth";
import { expireProductCache } from "@/lib/product-cache";
import {
  parseCategoryCreateInput,
  parseCategoryUpdateInput,
} from "@/lib/category-validation";

const NOT_ALLOWED = formError("You don't have permission to do that.");

function toFormError(error: unknown): FormState {
  if (error instanceof FieldError)
    return formError(error.message, { [error.field]: error.message });
  if (error instanceof UserFacingError) return formError(error.message);
  throw error;
}

function revalidateCategories() {
  expireProductCache();
  revalidatePath("/admin", "layout");
  revalidatePath("/");
  revalidatePath("/products");
}

export async function saveCategory(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return NOT_ALLOWED;

  const raw = Object.fromEntries(formData);
  const categoryId = typeof raw.id === "string" && raw.id ? raw.id : null;
  if (categoryId && categoryId.length > 100) return formError("Invalid category.");

  if (categoryId) {
    const parsed = parseCategoryUpdateInput(raw);
    if (!parsed.ok) {
      return formError("Please fix the highlighted fields.", parsed.fieldErrors);
    }

    try {
      await updateCategory(admin, categoryId, parsed.data);
    } catch (error) {
      return toFormError(error);
    }
    revalidateCategories();
    return formSuccess("Category saved.");
  }

  const parsed = parseCategoryCreateInput(raw);
  if (!parsed.ok)
    return formError("Please fix the highlighted fields.", parsed.fieldErrors);

  try {
    await createCategory(admin, parsed.data);
  } catch (error) {
    return toFormError(error);
  }
  revalidateCategories();
  redirect("/admin/categories?created=1");
}

export async function setCategoryActiveAction(
  categoryId: string,
  isActive: boolean,
): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return NOT_ALLOWED;
  if (typeof categoryId !== "string" || !categoryId || categoryId.length > 100) {
    return formError("Invalid category.");
  }
  if (typeof isActive !== "boolean") return formError("Invalid category status.");

  try {
    await setCategoryActive(admin, categoryId, isActive);
    revalidateCategories();
    return formSuccess(isActive ? "Category restored." : "Category archived.");
  } catch (error) {
    return toFormError(error);
  }
}

export async function deleteCategoryAction(categoryId: string): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return NOT_ALLOWED;
  if (typeof categoryId !== "string" || !categoryId || categoryId.length > 100) {
    return formError("Invalid category.");
  }

  try {
    await deleteCategory(admin, categoryId);
  } catch (error) {
    return toFormError(error);
  }
  revalidateCategories();
  redirect("/admin/categories?deleted=1");
}
