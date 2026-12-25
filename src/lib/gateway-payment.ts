import "server-only";

import { randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { UserFacingError } from "@/lib/action-result";
import { recordAudit, SYSTEM_ACTOR } from "@/lib/audit";
import { queueOrderEmail } from "@/lib/email-outbox";
import { expirePendingOrder } from "@/lib/expire-pending-orders";
import { withSerializableRetry } from "@/lib/prisma-transaction";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  getSslcommerzConfig,
  validatePayment,
  type SslcommerzConfig,
} from "@/lib/sslcommerz";

const MAX_ATTEMPTS_PER_ORDER = 5;

type Deps = { config?: SslcommerzConfig | null; fetchImpl?: typeof fetch };

/**
 * Begin (or restart) an online payment for the customer's own unpaid order and
 * return the SSLCOMMERZ page to send them to. Every start creates a fresh
 * transaction reference, because the gateway needs a unique one per session.
 */
export async function startGatewayPayment(
  userId: string,
  orderId: string,
  options: { appUrl: string } & Deps,
): Promise<{ gatewayUrl: string }> {
  const config = options.config === undefined ? getSslcommerzConfig() : options.config;
  if (!config) throw new UserFacingError("Online payment is not available right now.");

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      expiresAt: true,
      totalTk: true,
      recipientName: true,
      phone: true,
      addressLine1: true,
      city: true,
      postalCode: true,
      user: { select: { email: true } },
      items: { select: { quantity: true } },
      payments: { orderBy: { createdAt: "desc" }, select: { method: true } },
    },
  });
  if (!order) throw new UserFacingError("Order not found.");
  if (order.status === "CONFIRMED")
    throw new UserFacingError("This order is already paid.");
  if (order.status !== "PENDING_PAYMENT" || order.expiresAt <= new Date()) {
    throw new UserFacingError(
      "This order's payment time has run out. Please place the order again.",
    );
  }
  if (order.payments[0]?.method !== "SSLCOMMERZ") {
    throw new UserFacingError("This order was not placed with online payment.");
  }
  if (order.payments.length >= MAX_ATTEMPTS_PER_ORDER) {
    throw new UserFacingError(
      "Too many payment attempts for this order. Please place a new order.",
    );
  }

  const reference = `SSL-${randomUUID()}`;
  await prisma.paymentAttempt.create({
    data: {
      orderId: order.id,
      method: "SSLCOMMERZ",
      status: "PENDING",
      reference,
      idempotencyKey: `SSLSTART-${userId}-${randomUUID()}`,
    },
  });

  const base = options.appUrl.replace(/\/+$/, "");
  try {
    const session = await createSession(
      config,
      {
        tranId: reference,
        amountTk: order.totalTk,
        successUrl: `${base}/api/payments/sslcommerz/success`,
        failUrl: `${base}/api/payments/sslcommerz/fail`,
        cancelUrl: `${base}/api/payments/sslcommerz/cancel`,
        ipnUrl: `${base}/api/payments/sslcommerz/ipn`,
        customer: {
          name: order.recipientName,
          email: order.user.email,
          phone: order.phone,
          address: order.addressLine1,
          city: order.city,
          postalCode: order.postalCode ?? "",
        },
        description: `NEXORA order ${order.orderNumber}`,
        itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      },
      options.fetchImpl,
    );
    return { gatewayUrl: session.gatewayUrl };
    } catch (error) {
    const reason = describeError(error);
    console.error("Payment session failed:", reason);
    await prisma.paymentAttempt.updateMany({
      where: { reference, status: "PENDING" },
      data: { status: "FAILED" },
    });
    throw new UserFacingError(
      !config.live && process.env.NODE_ENV !== "production"
        ? `Gateway error (shown in test mode only): ${reason}`
        : "We couldn't reach the payment gateway. Please try again in a moment.",
    );
  }
}

export type GatewayOutcome =
  | {
      kind: "confirmed" | "already_confirmed" | "late" | "duplicate";
      orderId: string;
      orderNumber: string;
    }
  | { kind: "not_valid" | "mismatch"; orderId: string; orderNumber: string }
  | { kind: "unknown" };

/**
 * Turn a gateway notification into an order state change, safely.
 *
 * Both the customer's browser return and the server-to-server notification
 * (IPN) end up here. Neither is trusted: the posted values are only keys for
 * looking things up, and the payment is confirmed by asking SSLCOMMERZ's
 * validation API, then checking transaction id, amount and currency against
 * our own order. Calling this again with the same payment changes nothing.
 */
export async function settleGatewayPayment(
  notification: { tranId: string; valId: string },
  options: Deps = {},
): Promise<GatewayOutcome> {
  const config = options.config === undefined ? getSslcommerzConfig() : options.config;
  if (!config) return { kind: "unknown" };

  const attempt = await prisma.paymentAttempt.findUnique({
    where: { reference: notification.tranId },
    select: {
      id: true,
      method: true,
      status: true,
      orderId: true,
      order: {
        select: { orderNumber: true, totalTk: true, status: true, expiresAt: true },
      },
    },
  });
  if (!attempt || attempt.method !== "SSLCOMMERZ") return { kind: "unknown" };

  const ref = { orderId: attempt.orderId, orderNumber: attempt.order.orderNumber };
  if (attempt.status === "SUCCEEDED") return { kind: "already_confirmed", ...ref };

  const result = await validatePayment(config, notification.valId, options.fetchImpl);
  if (
    !["VALID", "VALIDATED"].includes(result.status) ||
    result.tranId !== notification.tranId
  ) {
    return { kind: "not_valid", ...ref };
  }

  if (result.currency !== "BDT" || result.amountPaisa !== attempt.order.totalTk * 100) {
    await prisma.$transaction((tx) =>
      recordAudit(tx, SYSTEM_ACTOR, {
        action: "payment.mismatch",
        entityType: "order",
        entityId: attempt.orderId,
        details: {
          tranId: notification.tranId,
          amountPaisa: result.amountPaisa,
          currency: result.currency,
        },
      }),
    );
    return { kind: "mismatch", ...ref };
  }

  // An unpaid reservation that has run out is released first, so the late
  // payment below is recognised as late instead of silently confirming it.
  if (
    attempt.order.status === "PENDING_PAYMENT" &&
    attempt.order.expiresAt <= new Date()
  ) {
    await expirePendingOrder(attempt.orderId);
  }

  const kind = await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const current = await tx.paymentAttempt.findUniqueOrThrow({
          where: { id: attempt.id },
          select: { status: true, order: { select: { status: true } } },
        });
        if (current.status === "SUCCEEDED") return "already_confirmed" as const;

        const paid = await tx.paymentAttempt.updateMany({
          where: { id: attempt.id, status: { in: ["PENDING", "CANCELLED", "FAILED"] } },
          data: { status: "SUCCEEDED", providerRef: result.valId },
        });
        if (paid.count !== 1) return "already_confirmed" as const;

        const confirmed = await tx.order.updateMany({
          where: { id: attempt.orderId, status: "PENDING_PAYMENT" },
          data: { status: "CONFIRMED" },
        });
        if (confirmed.count === 1) {
          // Other open sessions for the same order are no longer needed.
          await tx.paymentAttempt.updateMany({
            where: {
              orderId: attempt.orderId,
              status: "PENDING",
              id: { not: attempt.id },
            },
            data: { status: "CANCELLED" },
          });
          await queueOrderEmail(tx, attempt.orderId, "ORDER_CONFIRMED");
          return "confirmed" as const;
        }

        // Money arrived for an order we cannot fulfil: keep the evidence for a refund.
        const alreadyPaid = current.order.status === "CONFIRMED";
        await recordAudit(tx, SYSTEM_ACTOR, {
          action: alreadyPaid ? "payment.duplicate" : "payment.after_cancellation",
          entityType: "order",
          entityId: attempt.orderId,
          details: {
            tranId: notification.tranId,
            valId: result.valId,
            amountPaisa: result.amountPaisa,
          },
        });
        return alreadyPaid ? ("duplicate" as const) : ("late" as const);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    ),
  );

  return { kind, ...ref };
}

/** Node's "fetch failed" hides the real cause (DNS, certificate...) inside `cause`. */
function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const cause = error.cause instanceof Error ? ` (${error.cause.message})` : "";
  return `${error.message}${cause}`;
}
