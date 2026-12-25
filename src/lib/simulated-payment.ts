import "server-only";

import { randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { UserFacingError } from "@/lib/action-result";
import type { PaymentSimulationInput } from "@/lib/checkout-validation";
import { queueOrderEmail } from "@/lib/email-outbox";
import { expirePendingOrder } from "@/lib/expire-pending-orders";
import { isPaymentMethodEnabled } from "@/lib/payment-config";
import { withSerializableRetry } from "@/lib/prisma-transaction";
import { prisma } from "@/lib/prisma";

export type SimulatedPaymentResult = {
  orderNumber: string;
  status: "CONFIRMED" | "PAYMENT_FAILED" | "CANCELLED" | "EXPIRED";
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/**
 * Apply a simulated payment outcome to one of the customer's orders.
 *
 * Development tool only: it is refused unless ENABLE_SIMULATED_PAYMENT=true.
 * Every state change is a conditional update guarded by the current status,
 * and `requestKey` makes a retried request replay instead of re-applying.
 */
export async function settleSimulatedPayment(
  userId: string,
  { orderId, outcome, requestKey }: PaymentSimulationInput,
): Promise<SimulatedPaymentResult> {
  if (!isPaymentMethodEnabled("SIMULATED_ONLINE")) {
    throw new UserFacingError("Simulated payment is not available.");
  }

  const idempotencyKey = `SIM-${userId}-${requestKey}`;

  const settle = () =>
    prisma.$transaction(
      async (tx): Promise<SimulatedPaymentResult> => {
        const order = await tx.order.findFirst({
          where: { id: orderId, userId },
          select: { id: true, orderNumber: true, status: true, expiresAt: true },
        });
        if (!order) throw new UserFacingError("Order not found.");

        const done = (status: SimulatedPaymentResult["status"]) => ({
          orderNumber: order.orderNumber,
          status,
        });

        if (order.status === "CONFIRMED") return done("CONFIRMED");
        if (order.status === "CANCELLED") return done("CANCELLED");
        if (order.expiresAt <= new Date()) return done("EXPIRED");

        const replay = await tx.paymentAttempt.findUnique({
          where: { idempotencyKey },
          select: { orderId: true, status: true },
        });
        if (replay) {
          if (replay.orderId !== order.id) {
            throw new UserFacingError("Invalid payment request key.");
          }
          if (replay.status === "SUCCEEDED") return done("CONFIRMED");
          if (replay.status === "FAILED") return done("PAYMENT_FAILED");
          if (replay.status === "CANCELLED") return done("CANCELLED");
          throw new UserFacingError("This payment attempt is already being processed.");
        }

        const latest = await tx.paymentAttempt.findFirst({
          where: { orderId: order.id },
          orderBy: { createdAt: "desc" },
        });

        let attemptId: string;
        if (latest?.status === "PENDING" && latest.idempotencyKey.startsWith("PAY-")) {
          // Bind the attempt created at checkout to this browser request.
          attemptId = (
            await tx.paymentAttempt.update({
              where: { id: latest.id },
              data: { idempotencyKey },
            })
          ).id;
        } else if (latest?.status === "FAILED") {
          // A new request key after a recorded failure is an explicit retry.
          attemptId = (
            await tx.paymentAttempt.create({
              data: {
                orderId: order.id,
                method: "SIMULATED_ONLINE",
                status: "PENDING",
                reference: `SIM-${randomUUID()}`,
                idempotencyKey,
              },
            })
          ).id;
        } else {
          throw new UserFacingError(
            "A payment attempt is already active. Refresh the page and try again.",
          );
        }

        const stale = () =>
          new UserFacingError("Order state changed. Refresh to see the latest status.");

        if (outcome === "failure") {
          const failed = await tx.paymentAttempt.updateMany({
            where: { id: attemptId, status: "PENDING" },
            data: { status: "FAILED" },
          });
          if (failed.count !== 1) throw stale();
          return done("PAYMENT_FAILED");
        }

        if (outcome === "success") {
          const confirmed = await tx.order.updateMany({
            where: {
              id: order.id,
              status: "PENDING_PAYMENT",
              expiresAt: { gt: new Date() },
            },
            data: { status: "CONFIRMED" },
          });
          const paid = await tx.paymentAttempt.updateMany({
            where: { id: attemptId, status: "PENDING" },
            data: { status: "SUCCEEDED" },
          });
          if (confirmed.count !== 1 || paid.count !== 1) throw stale();
          await queueOrderEmail(tx, order.id, "ORDER_CONFIRMED");
          return done("CONFIRMED");
        }

        // outcome === "cancel": release the reservation exactly once.
        const cancelled = await tx.order.updateMany({
          where: { id: order.id, status: "PENDING_PAYMENT" },
          data: { status: "CANCELLED", fulfillmentStatus: "CANCELLED" },
        });
        const paymentCancelled = await tx.paymentAttempt.updateMany({
          where: { id: attemptId, status: "PENDING" },
          data: { status: "CANCELLED" },
        });
        if (cancelled.count !== 1 || paymentCancelled.count !== 1) throw stale();

        const items = await tx.orderItem.findMany({
          where: { orderId: order.id },
          select: { productId: true, quantity: true },
        });
        for (const item of items) {
          await tx.product.updateMany({
            where: { id: item.productId },
            data: { stockQuantity: { increment: item.quantity } },
          });
        }
        return done("CANCELLED");
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5_000,
        timeout: 10_000,
      },
    );

  let result: SimulatedPaymentResult;
  try {
    result = await withSerializableRetry(settle);
  } catch (error) {
    // A concurrent replay can win the unique-key write. Report the committed
    // outcome instead of applying a second transition.
    if (!isUniqueConstraintError(error)) throw error;
    result = await readCommittedOutcome(userId, orderId, idempotencyKey, error);
  }

  if (result.status !== "EXPIRED") return result;

  await expirePendingOrder(orderId);
  const current = await prisma.order.findFirst({
    where: { id: orderId, userId },
    select: { orderNumber: true, status: true },
  });
  return {
    orderNumber: result.orderNumber,
    status: current?.status === "CONFIRMED" ? "CONFIRMED" : "CANCELLED",
  };
}

async function readCommittedOutcome(
  userId: string,
  orderId: string,
  idempotencyKey: string,
  originalError: unknown,
): Promise<SimulatedPaymentResult> {
  const [replay, order] = await Promise.all([
    prisma.paymentAttempt.findUnique({
      where: { idempotencyKey },
      select: { orderId: true, status: true },
    }),
    prisma.order.findFirst({
      where: { id: orderId, userId },
      select: { orderNumber: true, status: true },
    }),
  ]);

  if (order?.status === "CONFIRMED") {
    return { orderNumber: order.orderNumber, status: "CONFIRMED" };
  }
  if (order?.status === "CANCELLED") {
    return { orderNumber: order.orderNumber, status: "CANCELLED" };
  }
  if (order && replay?.orderId === orderId && replay.status === "FAILED") {
    return { orderNumber: order.orderNumber, status: "PAYMENT_FAILED" };
  }
  throw originalError;
}
