import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { EmailKind, FulfillmentStatus } from "@/generated/prisma/enums";
import { UserFacingError } from "@/lib/action-result";
import { recordAudit, type AuditActor } from "@/lib/audit";
import { queueOrderEmail } from "@/lib/email-outbox";
import { canTransition } from "@/lib/order-transitions";
import { withSerializableRetry } from "@/lib/prisma-transaction";
import { prisma } from "@/lib/prisma";

/** Customer-facing milestones that trigger an email. */
const CUSTOMER_EMAIL: Partial<Record<FulfillmentStatus, EmailKind>> = {
  SHIPPED: "ORDER_SHIPPED",
  DELIVERED: "ORDER_DELIVERED",
  CANCELLED: "ORDER_CANCELLED",
};

export type FulfillmentChange = {
  orderId: string;
  to: FulfillmentStatus;
  /** Required when cancelling; optional context otherwise. */
  note: string;
};

/**
 * Move an order through fulfilment. Everything happens in one Serializable
 * transaction, guarded by the order's current status, so two administrators
 * (or a double click) can never apply the same step twice.
 *
 * - Cancelling releases reserved stock exactly once.
 * - Delivering a cash-on-delivery order records the cash as collected.
 * - Refunds for already-paid online orders are NOT automated; the audit entry
 *   flags `refundRequired` for manual handling.
 * - Returned goods are not restocked automatically (they may be damaged); use
 *   a stock adjustment after inspection.
 */
export async function changeFulfillment(actor: AuditActor, change: FulfillmentChange) {
  const { orderId, to, note } = change;
  if (to === "CANCELLED" && note.length < 3) {
    throw new UserFacingError("Give a reason for cancelling the order.");
  }

  return withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const order = await tx.order.findUnique({
          where: { id: orderId },
          select: {
            id: true,
            status: true,
            fulfillmentStatus: true,
            items: { select: { productId: true, quantity: true } },
            payments: { select: { method: true, status: true } },
          },
        });
        if (!order) throw new UserFacingError("Order not found.");
        if (order.status !== "CONFIRMED") {
          throw new UserFacingError(
            "Only confirmed orders can be updated. This order is waiting for payment or already cancelled.",
          );
        }

        if (to === "CANCELLED") {
          const booked = await tx.shipment.findUnique({
            where: { orderId },
            select: { id: true },
          });
          if (booked) {
            throw new UserFacingError(
              "A courier is booked for this order. Cancel the courier booking first.",
            );
          }
        }

        const from = order.fulfillmentStatus;
        if (!canTransition(from, to)) {
          throw new UserFacingError(
            "That status change isn't allowed from the current status.",
          );
        }

        const moved = await tx.order.updateMany({
          where: { id: orderId, status: "CONFIRMED", fulfillmentStatus: from },
          data: {
            fulfillmentStatus: to,
            ...(to === "CANCELLED" ? { status: "CANCELLED" } : {}),
          },
        });
        if (moved.count !== 1) {
          throw new UserFacingError(
            "Someone else just updated this order. Refresh and try again.",
          );
        }

        const paidOnline = order.payments.some(
          (payment) => payment.method !== "COD" && payment.status === "SUCCEEDED",
        );

        if (to === "DELIVERED") {
          // Cash is collected by the courier at the door.
          await tx.paymentAttempt.updateMany({
            where: { orderId, method: "COD", status: "PENDING" },
            data: { status: "SUCCEEDED" },
          });
        }

        if (to === "CANCELLED" || to === "RETURNED") {
          await tx.paymentAttempt.updateMany({
            where: { orderId, status: "PENDING" },
            data: { status: "CANCELLED" },
          });
        }

        if (to === "CANCELLED") {
          for (const item of order.items) {
            await tx.product.updateMany({
              where: { id: item.productId },
              data: { stockQuantity: { increment: item.quantity } },
            });
          }
        }

        const emailKind = CUSTOMER_EMAIL[to];
        if (emailKind) await queueOrderEmail(tx, orderId, emailKind);

        await recordAudit(tx, actor, {
          action: "order.fulfillment",
          entityType: "order",
          entityId: orderId,
          details: {
            from,
            to,
            note: note || null,
            ...(to === "CANCELLED" ? { stockRestored: true } : {}),
            ...((to === "CANCELLED" || to === "RETURNED") && paidOnline
              ? { refundRequired: true }
              : {}),
          },
        });

        return {
          refundRequired: (to === "CANCELLED" || to === "RETURNED") && paidOnline,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    ),
  );
}
