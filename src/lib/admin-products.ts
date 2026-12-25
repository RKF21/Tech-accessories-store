import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { FieldError, UserFacingError } from "@/lib/action-result";
import { recordAudit, type AuditActor } from "@/lib/audit";
import type { ImageStorage } from "@/lib/storage";
import { prisma } from "@/lib/prisma";
import {
  MAX_STOCK,
  type ProductCreateInput,
  type ProductUpdateInput,
  type StockAdjustmentInput,
} from "@/lib/product-validation";

const EDITABLE_FIELDS = [
  "name",
  "slug",
  "sku",
  "summary",
  "description",
  "priceTk",
  "compareAtPriceTk",
  "status",
  "isFeatured",
  "categoryId",
] as const;

async function assertUnique(
  tx: Prisma.TransactionClient,
  input: { slug: string; sku: string },
  excludeId?: string,
) {
  const clash = await tx.product.findFirst({
    where: {
      OR: [{ slug: input.slug }, { sku: input.sku }],
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { slug: true, sku: true },
  });
  if (clash?.slug === input.slug) {
    throw new FieldError("slug", "Another product already uses this URL slug.");
  }
  if (clash?.sku === input.sku) {
    throw new FieldError("sku", "Another product already uses this SKU.");
  }
}

async function assertCategory(
  tx: Prisma.TransactionClient,
  categoryId: string,
  allowExistingArchived = false,
) {
  const category = await tx.category.findUnique({
    where: { id: categoryId },
    select: { id: true, isActive: true },
  });
  if (!category || (!category.isActive && !allowExistingArchived)) {
    throw new FieldError("categoryId", "Choose an active category.");
  }
}

/** Translate a lost uniqueness race into a message instead of a crash. */
function mapUniqueRace(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new UserFacingError(
      "Another product just used this slug or SKU. Review the details and save again.",
    );
  }
  throw error;
}

export async function createProduct(actor: AuditActor, input: ProductCreateInput) {
  try {
    return await prisma.$transaction(async (tx) => {
      await assertCategory(tx, input.categoryId);
      await assertUnique(tx, input);

      const product = await tx.product.create({
        data: input,
        select: { id: true, slug: true },
      });
      await recordAudit(tx, actor, {
        action: "product.create",
        entityType: "product",
        entityId: product.id,
        details: { ...input },
      });
      return product;
    });
  } catch (error) {
    return mapUniqueRace(error);
  }
}

/** Updates catalogue details. Stock is changed only through {@link adjustStock}. */
export async function updateProduct(
  actor: AuditActor,
  productId: string,
  input: ProductUpdateInput,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.product.findUnique({ where: { id: productId } });
      if (!before) throw new UserFacingError("This product no longer exists.");

      await assertCategory(tx, input.categoryId, input.categoryId === before.categoryId);
      await assertUnique(tx, input, productId);

      const changes: Record<string, { from: unknown; to: unknown }> = {};
      for (const field of EDITABLE_FIELDS) {
        if (before[field] !== input[field]) {
          changes[field] = { from: before[field], to: input[field] };
        }
      }
      if (Object.keys(changes).length === 0) {
        return {
          id: before.id,
          slug: before.slug,
          previousSlug: before.slug,
          changed: false,
        };
      }

      await tx.product.update({ where: { id: productId }, data: input });
      await recordAudit(tx, actor, {
        action: "product.update",
        entityType: "product",
        entityId: productId,
        details: { changes } as Prisma.InputJsonObject,
      });
      return {
        id: before.id,
        slug: input.slug,
        previousSlug: before.slug,
        changed: true,
      };
    });
  } catch (error) {
    return mapUniqueRace(error);
  }
}

/**
 * Relative stock change. A conditional UPDATE keeps it correct while
 * customers are buying: stock can never drop below zero or above the maximum.
 */
export async function adjustStock(actor: AuditActor, input: StockAdjustmentInput) {
  const { productId, delta, reason } = input;

  // A single conditional UPDATE is atomic under the default isolation level (the row is
  // locked and the condition re-checked), so no Serializable retries are needed.
  return prisma.$transaction(async (tx) => {
    const applied = await tx.product.updateMany({
      where:
        delta < 0
          ? { id: productId, stockQuantity: { gte: -delta } }
          : { id: productId, stockQuantity: { lte: MAX_STOCK - delta } },
      data: { stockQuantity: { increment: delta } },
    });

    if (applied.count !== 1) {
      const product = await tx.product.findUnique({
        where: { id: productId },
        select: { stockQuantity: true },
      });
      if (!product) throw new UserFacingError("This product no longer exists.");
      throw new UserFacingError(
        delta < 0
          ? `Only ${product.stockQuantity} in stock; stock can't go below zero.`
          : "That would exceed the maximum stock level.",
      );
    }

    const after = await tx.product.findUniqueOrThrow({
      where: { id: productId },
      select: { stockQuantity: true, slug: true },
    });
    await recordAudit(tx, actor, {
      action: "product.stock_adjust",
      entityType: "product",
      entityId: productId,
      details: {
        delta,
        reason,
        from: after.stockQuantity - delta,
        to: after.stockQuantity,
      },
    });
    return { slug: after.slug, stockQuantity: after.stockQuantity };
  });
}

/**
 * Permanently remove a product. Deliberately strict:
 * - only ARCHIVED products (so a live product can never be deleted by one click);
 * - order history keeps its own copy of name, SKU, price and quantity, so past
 *   orders stay readable; they just can no longer link back to this product;
 * - customers' carts lose the item, its images and stock record are removed;
 * - the deletion is written to the audit log with a snapshot of what was removed.
 */
export async function deleteProduct(
  actor: AuditActor,
  storage: ImageStorage | null,
  productId: string,
) {
  const removed = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: productId },
      include: { images: { select: { path: true } } },
    });
    if (!product) throw new UserFacingError("This product no longer exists.");
    if (product.status !== "ARCHIVED") {
      throw new UserFacingError(
        "Only archived products can be deleted. Archive it first, then delete it.",
      );
    }

    const [orderLines, carts] = await Promise.all([
      tx.orderItem.findMany({ where: { productId }, select: { orderId: true } }),
      tx.cartItem.count({ where: { productId } }),
    ]);

    // Cart lines block the delete (foreign key), so they go first.
    await tx.cartItem.deleteMany({ where: { productId } });
    await tx.product.delete({ where: { id: productId } }); // images are removed with it

    await recordAudit(tx, actor, {
      action: "product.delete",
      entityType: "product",
      entityId: productId,
      details: {
        name: product.name,
        sku: product.sku,
        slug: product.slug,
        priceTk: product.priceTk,
        stockQuantity: product.stockQuantity,
        orders: new Set(orderLines.map((line) => line.orderId)).size,
        carts,
        images: product.images.length,
      },
    });
    return { slug: product.slug, imagePaths: product.images.map((image) => image.path) };
  });

  // Best effort: a leftover file is harmless; a storage hiccup must not undo the delete.
  if (storage && removed.imagePaths.length > 0) {
    await storage.remove(removed.imagePaths).catch(() => undefined);
  }
  return { slug: removed.slug };
}
