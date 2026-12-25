import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { EmailKind } from "@/generated/prisma/enums";
import { COURIER_LABELS } from "@/lib/courier";
import { isDueForRetry } from "@/lib/email-outbox-schedule";
import { renderOrderEmail, type OrderEmailData } from "@/lib/email-templates";
import { sendEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { getSiteUrl } from "@/lib/site-url";

export const MAX_EMAIL_ATTEMPTS = 5;

type Sender = typeof sendEmail;

/**
 * Queue an order email inside the caller's transaction, so the email exists
 * if and only if the order change committed. The unique (orderId, kind) index
 * makes queueing idempotent: a customer receives each message once.
 */
export async function queueOrderEmail(
  tx: Prisma.TransactionClient,
  orderId: string,
  kind: EmailKind,
): Promise<void> {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: { user: { select: { email: true } } },
  });
  if (!order) return;

  await tx.emailOutbox.createMany({
    data: [{ orderId, kind, toEmail: order.user.email }],
    skipDuplicates: true,
  });
}

async function loadEmailData(orderId: string): Promise<OrderEmailData | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      recipientName: true,
      phone: true,
      addressLine1: true,
      addressLine2: true,
      area: true,
      city: true,
      postalCode: true,
      subtotalTk: true,
      deliveryFeeTk: true,
      totalTk: true,
      deliveryNameSnapshot: true,
      items: {
        select: { productNameSnapshot: true, quantity: true, lineTotalTk: true },
      },
      payments: { orderBy: { createdAt: "desc" }, take: 1, select: { method: true } },
      shipment: { select: { provider: true, trackingCode: true, status: true } },
    },
  });
  if (!order) return null;

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    recipientName: order.recipientName,
    paymentMethod: order.payments[0]?.method === "COD" ? "COD" : "SIMULATED_ONLINE",
    items: order.items.map((item) => ({
      name: item.productNameSnapshot,
      quantity: item.quantity,
      lineTotalTk: item.lineTotalTk,
    })),
    subtotalTk: order.subtotalTk,
    deliveryFeeTk: order.deliveryFeeTk,
    totalTk: order.totalTk,
    deliveryName: order.deliveryNameSnapshot,
    address: [
      order.recipientName,
      order.phone,
      [order.addressLine1, order.addressLine2].filter(Boolean).join(", "),
      [order.area, order.city, order.postalCode].filter(Boolean).join(", "),
    ],
    tracking:
      order.shipment?.status === "BOOKED" && order.shipment.trackingCode
        ? {
            courier: COURIER_LABELS[order.shipment.provider] ?? order.shipment.provider,
            code: order.shipment.trackingCode,
          }
        : undefined,
    siteUrl: getSiteUrl().toString(),
  };
}

/**
 * Deliver queued emails. Safe to call from several places at once (after an
 * order change, from the cron job): each row is claimed with a compare-and-set
 * on its attempt counter, and Resend's idempotency key stops a retry after a
 * crash from sending twice.
 */
export async function flushEmailOutbox(
  options: { limit?: number; sender?: Sender } = {},
): Promise<{ sent: number; failed: number }> {
  const { limit = 20, sender = sendEmail } = options;
  const candidates = await prisma.emailOutbox.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: limit * 3,
  });

  let sent = 0;
  let failed = 0;
  for (const row of candidates
    .filter((c) => isDueForRetry(c.attempts, c.updatedAt))
    .slice(0, limit)) {
    const claimed = await prisma.emailOutbox.updateMany({
      where: { id: row.id, status: "PENDING", attempts: row.attempts },
      data: { attempts: { increment: 1 } },
    });
    if (claimed.count !== 1) continue; // another worker has it

    try {
      const data = await loadEmailData(row.orderId);
      if (!data) throw new Error("Order no longer exists.");
      const message = renderOrderEmail(row.kind, data);
      await sender({ to: row.toEmail, ...message, idempotencyKey: `outbox-${row.id}` });
      await prisma.emailOutbox.update({
        where: { id: row.id },
        data: { status: "SENT", sentAt: new Date(), lastError: null },
      });
      sent++;
    } catch (error) {
      const exhausted = row.attempts + 1 >= MAX_EMAIL_ATTEMPTS;
      await prisma.emailOutbox.update({
        where: { id: row.id },
        data: {
          status: exhausted ? "FAILED" : "PENDING",
          lastError: (error instanceof Error ? error.message : "Unknown error").slice(
            0,
            300,
          ),
        },
      });
      failed++;
    }
  }
  return { sent, failed };
}
