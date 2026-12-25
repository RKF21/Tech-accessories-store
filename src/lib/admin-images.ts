import "server-only";

import { randomUUID } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { UserFacingError } from "@/lib/action-result";
import { recordAudit, type AuditActor } from "@/lib/audit";
import {
  IMAGE_EXTENSIONS,
  MAX_IMAGES_PER_PRODUCT,
  MAX_IMAGE_BYTES,
  detectImageType,
} from "@/lib/image-validation";
import { prisma } from "@/lib/prisma";
import type { ImageStorage } from "@/lib/storage";

/**
 * All image changes for one product run one at a time: the product row is
 * locked until the transaction ends. Concurrent uploads queue up instead of
 * colliding, so limits and positions stay exact without retry loops.
 */
async function lockProduct(tx: Prisma.TransactionClient, productId: string) {
  await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR UPDATE`;
}

const loadImage = (tx: Prisma.TransactionClient, imageId: string) =>
  tx.productImage.findUnique({
    where: { id: imageId },
    include: { product: { select: { slug: true } } },
  });

export async function addProductImage(
  actor: AuditActor,
  storage: ImageStorage,
  input: { productId: string; bytes: Uint8Array; alt: string },
) {
  const { productId, bytes } = input;
  const alt = input.alt.trim().slice(0, 160);

  if (bytes.byteLength === 0) throw new UserFacingError("Choose an image file.");
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new UserFacingError(
      "That image is larger than 4 MB. Please compress it first.",
    );
  }
  const type = detectImageType(bytes);
  if (!type) throw new UserFacingError("Only JPEG, PNG or WebP images are allowed.");

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { slug: true, name: true },
  });
  if (!product) throw new UserFacingError("This product no longer exists.");

  const path = `products/${productId}/${randomUUID()}.${IMAGE_EXTENSIONS[type]}`;
  await storage.upload(path, bytes, type);

  try {
    await prisma.$transaction(async (tx) => {
      await lockProduct(tx, productId);
      const existing = await tx.productImage.findMany({
        where: { productId },
        select: { position: true },
      });
      if (existing.length >= MAX_IMAGES_PER_PRODUCT) {
        throw new UserFacingError(
          `A product can have at most ${MAX_IMAGES_PER_PRODUCT} images. Delete one first.`,
        );
      }
      const position = existing.reduce((max, row) => Math.max(max, row.position + 1), 0);

      const image = await tx.productImage.create({
        data: { productId, path, alt: alt || product.name, position },
      });
      await recordAudit(tx, actor, {
        action: "product.image_add",
        entityType: "product",
        entityId: productId,
        details: { imageId: image.id },
      });
    });
  } catch (error) {
    // The record was not saved, so don't leave an orphaned file behind.
    await storage.remove([path]).catch(() => undefined);
    throw error;
  }

  return { slug: product.slug };
}

export async function deleteProductImage(
  actor: AuditActor,
  storage: ImageStorage,
  imageId: string,
) {
  const removed = await prisma.$transaction(async (tx) => {
    const found = await loadImage(tx, imageId);
    if (!found) throw new UserFacingError("This image no longer exists.");
    await lockProduct(tx, found.productId);

    // Re-read under the lock: positions may have changed while we waited.
    const image = await loadImage(tx, imageId);
    if (!image) throw new UserFacingError("This image no longer exists.");

    await tx.productImage.delete({ where: { id: imageId } });
    // Close the gap so position 0 is always the primary image.
    await tx.productImage.updateMany({
      where: { productId: image.productId, position: { gt: image.position } },
      data: { position: { decrement: 1 } },
    });
    await recordAudit(tx, actor, {
      action: "product.image_delete",
      entityType: "product",
      entityId: image.productId,
      details: { imageId },
    });
    return { path: image.path, slug: image.product.slug };
  });

  // Best effort: a leftover file is harmless, a failed request must not undo the delete.
  await storage.remove([removed.path]).catch(() => undefined);
  return { slug: removed.slug };
}

export async function makePrimaryImage(actor: AuditActor, imageId: string) {
  return prisma.$transaction(async (tx) => {
    const found = await loadImage(tx, imageId);
    if (!found) throw new UserFacingError("This image no longer exists.");
    await lockProduct(tx, found.productId);

    const image = await loadImage(tx, imageId);
    if (!image) throw new UserFacingError("This image no longer exists.");
    if (image.position === 0) return { slug: image.product.slug };

    await tx.productImage.updateMany({
      where: { productId: image.productId, position: { lt: image.position } },
      data: { position: { increment: 1 } },
    });
    await tx.productImage.update({ where: { id: imageId }, data: { position: 0 } });
    await recordAudit(tx, actor, {
      action: "product.image_primary",
      entityType: "product",
      entityId: image.productId,
      details: { imageId },
    });
    return { slug: image.product.slug };
  });
}
