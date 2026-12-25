import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { PRODUCTS_TAG, productTag } from "@/lib/product-cache";
import { prisma } from "@/lib/prisma";
import { publicImageUrl } from "@/lib/storage";

export type ProductSortOption = "featured" | "newest" | "price-asc" | "price-desc";

type GetActiveProductsOptions = {
  query?: string;
  category?: string;
  sort?: ProductSortOption;
  featuredOnly?: boolean;
  take?: number;
};

export async function getActiveProducts({
  query = "",
  category = "",
  sort = "featured",
  featuredOnly = false,
  take,
}: GetActiveProductsOptions = {}) {
  const searchTerm = query.trim().slice(0, 100);
  const categorySlug = category.trim().slice(0, 100);

  const products = await prisma.product.findMany({
    where: {
      status: "ACTIVE",
      ...(featuredOnly ? { isFeatured: true } : {}),
      ...(categorySlug
        ? {
            category: {
              slug: categorySlug,
              isActive: true,
            },
          }
        : {}),
      ...(searchTerm
        ? {
            OR: [
              { name: { contains: searchTerm, mode: "insensitive" } },
              { summary: { contains: searchTerm, mode: "insensitive" } },
              {
                description: {
                  contains: searchTerm,
                  mode: "insensitive",
                },
              },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      slug: true,
      summary: true,
      priceTk: true,
      compareAtPriceTk: true,
      stockQuantity: true,
      isFeatured: true,
      category: {
        select: {
          name: true,
          slug: true,
        },
      },
      images: {
        orderBy: { position: "asc" },
        take: 1,
        select: { path: true, alt: true },
      },
    },
    ...(typeof take === "number"
      ? { take: Math.min(Math.max(Math.trunc(take), 1), 100) }
      : {}),
    orderBy:
      sort === "price-asc"
        ? [{ priceTk: "asc" }, { createdAt: "desc" }]
        : sort === "price-desc"
          ? [{ priceTk: "desc" }, { createdAt: "desc" }]
          : sort === "newest"
            ? [{ createdAt: "desc" }]
            : [{ isFeatured: "desc" }, { createdAt: "desc" }],
  });

  return products.map(({ images, ...product }) => ({
    ...product,
    image: toImage(images[0]),
  }));
}

export type ProductImageView = { src: string; alt: string };

/** Resolve a stored image row to a public URL; null when storage isn't configured. */
function toImage(
  row: { path: string; alt: string } | undefined,
): ProductImageView | null {
  const src = row ? publicImageUrl(row.path) : null;
  return row && src ? { src, alt: row.alt } : null;
}

export async function getActiveCategories() {
  return prisma.category.findMany({
    where: {
      isActive: true,
      products: {
        some: {
          status: "ACTIVE",
        },
      },
    },
    select: {
      name: true,
      slug: true,
    },
    orderBy: {
      name: "asc",
    },
  });
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Cached catalogue content for one product page. Stock is deliberately NOT
 * included: it changes with every order, so it is read live by
 * {@link getProductStock}. Admin edits expire this cache via `updateTag`.
 *
 * Returning `null` (unknown slug) lets the page call `notFound()` before any
 * HTML streams, which is what produces a real HTTP 404.
 */
export async function getActiveProductBySlug(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(PRODUCTS_TAG, productTag(slug));

  // Reject junk before it can create a cache entry or reach the database.
  if (slug.length > 100 || !SLUG_PATTERN.test(slug)) return null;

  const product = await prisma.product.findFirst({
    where: { slug, status: "ACTIVE" },
    select: {
      id: true,
      name: true,
      slug: true,
      sku: true,
      summary: true,
      description: true,
      priceTk: true,
      compareAtPriceTk: true,
      category: { select: { name: true, slug: true } },
      images: { orderBy: { position: "asc" }, select: { path: true, alt: true } },
    },
  });
  if (!product) return null;

  const { images, ...rest } = product;
  return {
    ...rest,
    images: images.flatMap((row) => {
      const image = toImage(row);
      return image ? [image] : [];
    }),
  };
}

/** Live stock level (never cached). */
export async function getProductStock(productId: string) {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { stockQuantity: true },
  });
  return product?.stockQuantity ?? 0;
}

/**
 * Slugs prerendered at build time. Cache Components requires at least one, so
 * an empty catalogue returns a reserved slug that resolves to a 404.
 */
export async function getActiveProductSlugs() {
  "use cache";
  cacheLife("hours");
  cacheTag(PRODUCTS_TAG);

  const products = await prisma.product.findMany({
    where: { status: "ACTIVE" },
    select: { slug: true },
    orderBy: { slug: "asc" },
    take: 500,
  });
  return products.length > 0 ? products.map((p) => p.slug) : ["_"];
}
