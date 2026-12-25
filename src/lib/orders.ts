import "server-only";

import { getCurrentSession } from "@/lib/auth-session";
import { expirePendingOrder, expirePendingOrders } from "@/lib/expire-pending-orders";
import { prisma } from "@/lib/prisma";

const orderListSelect = {
  id: true,
  orderNumber: true,
  status: true,
  fulfillmentStatus: true,
  totalTk: true,
  createdAt: true,
  items: {
    select: {
      id: true,
      productNameSnapshot: true,
      quantity: true,
      unitPriceTk: true,
    },
  },
  payments: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { status: true, method: true },
  },
} as const;

const orderDetailSelect = {
  id: true,
  orderNumber: true,
  status: true,
  fulfillmentStatus: true,
  expiresAt: true,
  totalTk: true,
  subtotalTk: true,
  deliveryFeeTk: true,
  deliveryNameSnapshot: true,
  recipientName: true,
  phone: true,
  addressLine1: true,
  addressLine2: true,
  area: true,
  city: true,
  postalCode: true,
  createdAt: true,
  items: {
    select: {
      id: true,
      productNameSnapshot: true,
      skuSnapshot: true,
      quantity: true,
      unitPriceTk: true,
      lineTotalTk: true,
    },
  },
  payments: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { status: true, method: true },
  },
  shipment: { select: { provider: true, trackingCode: true, status: true } },
} as const;

/** The signed-in customer's orders, newest first. `null` when signed out. */
export async function getMyOrders() {
  const session = await getCurrentSession();
  if (!session?.user?.id) return null;

  // Release abandoned reservations during normal traffic as well as via cron.
  await expirePendingOrders(25);

  return prisma.order.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: orderListSelect,
  });
}

/** One order, only if it belongs to the signed-in customer. */
export async function getMyOrder(orderId: string) {
  const session = await getCurrentSession();
  if (!session?.user?.id) return null;

  const where = { id: orderId, userId: session.user.id };
  const order = await prisma.order.findFirst({
    where,
    select: orderDetailSelect,
  });

  if (order?.status === "PENDING_PAYMENT" && order.expiresAt <= new Date()) {
    await expirePendingOrder(order.id);
    return prisma.order.findFirst({ where, select: orderDetailSelect });
  }

  return order;
}
