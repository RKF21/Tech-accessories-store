import type { FulfillmentStatus } from "@/generated/prisma/enums";

/**
 * Allowed fulfilment moves. Only `CONFIRMED` orders may move at all (enforced
 * by the service). Cancelling is possible only until the parcel ships.
 */
const TRANSITIONS: Record<FulfillmentStatus, readonly FulfillmentStatus[]> = {
  UNFULFILLED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "DELIVERY_FAILED"],
  DELIVERY_FAILED: ["SHIPPED", "RETURNED"],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
};

export function nextFulfillmentStatuses(
  from: FulfillmentStatus,
): readonly FulfillmentStatus[] {
  return TRANSITIONS[from];
}

export function canTransition(from: FulfillmentStatus, to: FulfillmentStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export const FULFILLMENT_LABELS: Record<FulfillmentStatus, string> = {
  UNFULFILLED: "Awaiting processing",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  DELIVERY_FAILED: "Delivery failed",
  RETURNED: "Returned",
  CANCELLED: "Cancelled",
};

/** Button wording for moving an order *to* a status. */
export const TRANSITION_ACTION_LABELS: Record<FulfillmentStatus, string> = {
  UNFULFILLED: "Reset",
  PROCESSING: "Start processing",
  SHIPPED: "Mark as shipped",
  DELIVERED: "Mark as delivered",
  DELIVERY_FAILED: "Delivery failed",
  RETURNED: "Mark as returned",
  CANCELLED: "Cancel order",
};
