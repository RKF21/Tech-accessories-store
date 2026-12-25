import { connection } from "next/server";
import type { MetadataRoute } from "next";

import { POLICY_SLUGS } from "@/content/policies";
import { getSiteUrl } from "@/lib/site-url";
import { prisma } from "@/lib/prisma";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();

  const siteUrl = getSiteUrl();

  const products = await prisma.product.findMany({
    where: {
      status: "ACTIVE",
    },
    select: {
      slug: true,
      updatedAt: true,
    },
    orderBy: {
      slug: "asc",
    },
  });

  return [
    {
      url: new URL("/", siteUrl).toString(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: new URL("/products", siteUrl).toString(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    ...POLICY_SLUGS.map((slug) => ({
      url: new URL(`/${slug}`, siteUrl).toString(),
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
    ...products.map((product) => ({
      url: new URL(`/products/${encodeURIComponent(product.slug)}`, siteUrl).toString(),
      lastModified: product.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
