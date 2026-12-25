import "server-only";

import { prisma } from "@/lib/prisma";
import { withSerializableRetry } from "@/lib/prisma-transaction";

/**
 * Expire one pending order and release its reserved inventory exactly once.
 * The conditional order update is the single-winner guard. Payment updates and
 * stock restoration happen in the same transaction as that state change.
 */
export async function expirePendingOrder(
  orderId: string,
  now = new Date(),
): Promise<boolean> {
  return withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const changed = await tx.order.updateMany({
          where: {
            id: orderId,
            status: "PENDING_PAYMENT",
            expiresAt: { lte: now },
          },
          data: {
            status: "CANCELLED",
            fulfillmentStatus: "CANCELLED",
          },
        });

        if (changed.count !== 1) return false;

        await tx.paymentAttempt.updateMany({
          where: { orderId, status: "PENDING" },
          data: { status: "CANCELLED" },
        });

        const items = await tx.orderItem.findMany({
          where: { orderId },
          select: { productId: true, quantity: true },
        });

        for (const item of items) {
          // OrderItem intentionally has no Product FK: snapshots must survive
          // product deletion. If a product was deleted, there is no stock row
          // left to restore.
          await tx.product.updateMany({
            where: { id: item.productId },
            data: { stockQuantity: { increment: item.quantity } },
          });
        }

        return true;
      },
      { isolationLevel: "Serializable", maxWait: 5_000, timeout: 10_000 },
    ),
  );
}

/** Process a bounded batch; safe to call from checkout and a scheduled route. */
export async function expirePendingOrders(limit = 50) {
  const safeLimit = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 100) : 50;
  const now = new Date();
  const candidates = await prisma.order.findMany({
    where: { status: "PENDING_PAYMENT", expiresAt: { lte: now } },
    select: { id: true },
    orderBy: { expiresAt: "asc" },
    take: safeLimit,
  });

  let expired = 0;
  for (const candidate of candidates) {
    if (await expirePendingOrder(candidate.id, now)) expired += 1;
  }

  return { scanned: candidates.length, expired };
}
