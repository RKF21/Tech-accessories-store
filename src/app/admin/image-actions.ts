"use server";

import { revalidatePath } from "next/cache";

import {
  formError,
  formSuccess,
  UserFacingError,
  type FormState,
} from "@/lib/action-result";
import { getAdminUser } from "@/lib/admin-auth";
import {
  addProductImage,
  deleteProductImage,
  makePrimaryImage,
} from "@/lib/admin-images";
import { MAX_IMAGE_BYTES } from "@/lib/image-validation";
import { expireProductCache } from "@/lib/product-cache";
import { getImageStorage, isStorageConfigured } from "@/lib/storage";

const NOT_ALLOWED = formError("You don't have permission to do that.");
const NOT_CONFIGURED = formError(
  "Image storage isn't configured yet. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
);

function toFormError(error: unknown): FormState {
  if (error instanceof UserFacingError) return formError(error.message);
  throw error;
}

function done(slug: string, message: string): FormState {
  expireProductCache(slug);
  revalidatePath("/admin", "layout");
  return formSuccess(message);
}

export async function uploadImageAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return NOT_ALLOWED;
  if (!isStorageConfigured()) return NOT_CONFIGURED;

  const productId = formData.get("productId");
  const file = formData.get("file");
  const alt = formData.get("alt");
  if (typeof productId !== "string" || !(file instanceof File) || file.size === 0) {
    return formError("Choose an image file.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return formError("That image is larger than 4 MB. Please compress it first.");
  }

  try {
    const { slug } = await addProductImage(admin, getImageStorage(), {
      productId,
      bytes: new Uint8Array(await file.arrayBuffer()),
      alt: typeof alt === "string" ? alt : "",
    });
    return done(slug, "Image uploaded.");
  } catch (error) {
    return toFormError(error);
  }
}

export async function deleteImageAction(imageId: string): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return NOT_ALLOWED;
  if (!isStorageConfigured()) return NOT_CONFIGURED;

  try {
    const { slug } = await deleteProductImage(admin, getImageStorage(), imageId);
    return done(slug, "Image deleted.");
  } catch (error) {
    return toFormError(error);
  }
}

export async function makePrimaryImageAction(imageId: string): Promise<FormState> {
  const admin = await getAdminUser();
  if (!admin) return NOT_ALLOWED;

  try {
    const { slug } = await makePrimaryImage(admin, imageId);
    return done(slug, "Primary image updated.");
  } catch (error) {
    return toFormError(error);
  }
}
