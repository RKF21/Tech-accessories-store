import { updateTag } from "next/cache";

export const PRODUCTS_TAG = "products";
export const productTag = (slug: string) => `product:${slug}`;

/**
 * Expire cached storefront product data immediately. Server Actions only
 * (`updateTag` is not allowed elsewhere), which is where admin edits happen.
 */
export function expireProductCache(...slugs: string[]): void {
  updateTag(PRODUCTS_TAG);
  for (const slug of new Set(slugs)) updateTag(productTag(slug));
}
