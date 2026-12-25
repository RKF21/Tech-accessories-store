import type { OrderStatus } from "@/generated/prisma/enums";

/**
 * Wording for an order's main status. An unconfirmed cash-on-delivery order is
 * waiting for the customer's phone code, not for a payment.
 */
export function orderStatusLabel(
  status: OrderStatus,
  paymentMethod?: string | null,
): string {
  switch (status) {
    case "PENDING_PAYMENT":
      return paymentMethod === "COD" ? "Awaiting phone confirmation" : "Awaiting payment";
    case "CONFIRMED":
      return "Confirmed";
    case "CANCELLED":
      return "Cancelled";
  }
}
