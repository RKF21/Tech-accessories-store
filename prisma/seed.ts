import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function main() {
  const categories = [
    {
      name: "Charging & Power",
      slug: "charging-power",
      description: "Chargers and portable power accessories.",
    },
    {
      name: "Connectivity",
      slug: "connectivity",
      description: "Hubs and everyday connectivity accessories.",
    },
    {
      name: "Desk & Productivity",
      slug: "desk-productivity",
      description: "Accessories for a more productive workspace.",
    },
  ];

  for (const category of categories) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        description: category.description,
      },
      create: category,
    });
  }

  const products = [
    {
      name: "Flux 65W Charger",
      slug: "flux-65w-charger",
      sku: "NXR-FLUX-001",
      summary: "Compact charging for everyday devices.",
      description: "A demo 65W charger for the NEXORA product catalogue.",
      priceTk: 3490,
      stockQuantity: 20,
      isFeatured: true,
      status: "ACTIVE" as const,
      categorySlug: "charging-power",
    },
    {
      name: "Arc USB-C Hub",
      slug: "arc-usb-c-hub",
      sku: "NXR-ARC-001",
      summary: "Expand your device connectivity.",
      description: "A demo USB-C hub for laptops and compatible devices.",
      priceTk: 2990,
      stockQuantity: 15,
      isFeatured: true,
      status: "ACTIVE" as const,
      categorySlug: "connectivity",
    },
    {
      name: "Volt Power Bank",
      slug: "volt-power-bank",
      sku: "NXR-VOLT-001",
      summary: "Portable power for life on the move.",
      description: "A demo power bank for the NEXORA product catalogue.",
      priceTk: 4990,
      stockQuantity: 12,
      isFeatured: true,
      status: "ACTIVE" as const,
      categorySlug: "charging-power",
    },
    {
      name: "Fold Laptop Stand",
      slug: "fold-laptop-stand",
      sku: "NXR-FOLD-001",
      summary: "A cleaner, more comfortable desk setup.",
      description: "A demo folding laptop stand for workspace productivity.",
      priceTk: 2590,
      stockQuantity: 18,
      isFeatured: true,
      status: "ACTIVE" as const,
      categorySlug: "desk-productivity",
    },
  ];

  for (const product of products) {
    const { categorySlug, ...data } = product;

    await prisma.product.upsert({
      where: { slug: product.slug },
      update: {
        ...data,
        category: {
          connect: { slug: categorySlug },
        },
      },
      create: {
        ...data,
        category: {
          connect: { slug: categorySlug },
        },
      },
    });
  }

  // This is intentionally a zero-fee development option, not a real delivery
  // policy. `update: {}` preserves any deliberate local configuration made
  // after the first seed run.
  await prisma.deliveryOption.upsert({
    where: { code: "DEMO_STANDARD" },
    update: {},
    create: {
      code: "DEMO_STANDARD",
      name: "Demo standard delivery",
      description: "Development-only delivery option; not a real delivery promise.",
      feeTk: 0,
      isActive: true,
    },
  });

  console.log(
    "Seed completed: 3 categories, 4 demo products and a demo delivery option.",
  );
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed.");
    throw error;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
