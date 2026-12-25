import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { UserFacingError } from "@/lib/action-result";
import { recordAudit, type AuditActor } from "@/lib/audit";
import type { CourierProvider } from "@/lib/courier";
import { prisma } from "@/lib/prisma";

/**
 * Book a parcel for an order that is being processed. The placeholder row is
 * created first (one shipment per order is a database rule), so two admins
 * clicking at once cannot book the same parcel twice with the courier.
 */
export async function bookCourier(
  actor: AuditActor,
  provider: CourierProvider,
  orderId: string,
) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      orderNumber: true,
      status: true,
      fulfillmentStatus: true,
      totalTk: true,
      recipientName: true,
      phone: true,
      addressLine1: true,
      city: true,
      items: { select: { quantity: true } },
      payments: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { method: true, status: true },
      },
    },
  });
  if (!order) throw new UserFacingError("Order not found.");
  if (order.status !== "CONFIRMED" || order.fulfillmentStatus !== "PROCESSING") {
    throw new UserFacingError("Start processing the order before booking a courier.");
  }

  try {
    await prisma.shipment.create({ data: { orderId, provider: provider.id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new UserFacingError(
        "A courier is already booked (or being booked) for this order.",
      );
    }
    throw error;
  }

  const payment = order.payments[0];
  const cashOnDelivery = payment?.method === "COD" && payment.status !== "SUCCEEDED";

  let booked: { consignmentId: string; trackingCode: string };
  try {
    booked = await provider.createShipment({
      orderNumber: order.orderNumber,
      recipientName: order.recipientName,
      phone: order.phone,
      address: order.addressLine1,
      city: order.city,
      amountToCollectTk: cashOnDelivery ? order.totalTk : 0,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    });
  } catch (error) {
    // Nothing was booked: remove the placeholder so the admin can try again.
    await prisma.shipment.deleteMany({ where: { orderId, status: "BOOKING" } });
    console.error(
      "Courier booking failed:",
      error instanceof Error ? error.message : "unknown",
    );
    throw new UserFacingError(
      "The courier service couldn't book this parcel. Please try again.",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.shipment.update({
      where: { orderId },
      data: {
        status: "BOOKED",
        consignmentId: booked.consignmentId,
        trackingCode: booked.trackingCode,
      },
    });
    await recordAudit(tx, actor, {
      action: "courier.book",
      entityType: "order",
      entityId: orderId,
      details: { provider: provider.id, trackingCode: booked.trackingCode },
    });
  });
  return { trackingCode: booked.trackingCode };
}

/** Remove a booking (needed before an order with a booked parcel can be cancelled). */
export async function cancelCourierBooking(actor: AuditActor, orderId: string) {
  await prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.findUnique({ where: { orderId } });
    if (!shipment) throw new UserFacingError("There is no courier booking to cancel.");
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: { fulfillmentStatus: true },
    });
    if (order.fulfillmentStatus !== "PROCESSING") {
      throw new UserFacingError(
        "A booking can only be cancelled before the order is shipped.",
      );
    }
    await tx.shipment.delete({ where: { orderId } });
    await recordAudit(tx, actor, {
      action: "courier.cancel",
      entityType: "order",
      entityId: orderId,
      details: { provider: shipment.provider, trackingCode: shipment.trackingCode },
    });
  });
}
