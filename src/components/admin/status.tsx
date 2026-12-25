import type {
  FulfillmentStatus,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
} from "@/generated/prisma/enums";
import { orderStatusLabel } from "@/lib/order-labels";
import { FULFILLMENT_LABELS } from "@/lib/order-transitions";

import { Badge } from "./ui";

const ORDER_TONE = {
  PENDING_PAYMENT: "warn",
  CONFIRMED: "good",
  CANCELLED: "bad",
} as const;
export function OrderStatusBadge({
  status,
  method,
}: {
  status: OrderStatus;
  method?: string | null;
}) {
  return <Badge tone={ORDER_TONE[status]}>{orderStatusLabel(status, method)}</Badge>;
}

const FULFILLMENT_TONE: Record<
  FulfillmentStatus,
  "neutral" | "info" | "good" | "warn" | "bad"
> = {
  UNFULFILLED: "warn",
  PROCESSING: "info",
  SHIPPED: "info",
  DELIVERED: "good",
  DELIVERY_FAILED: "bad",
  RETURNED: "neutral",
  CANCELLED: "bad",
};

export function FulfillmentBadge({ status }: { status: FulfillmentStatus }) {
  return <Badge tone={FULFILLMENT_TONE[status]}>{FULFILLMENT_LABELS[status]}</Badge>;
}

const PRODUCT_TONE = { DRAFT: "neutral", ACTIVE: "good", ARCHIVED: "warn" } as const;

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return (
    <Badge tone={PRODUCT_TONE[status]}>
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </Badge>
  );
}

const PAYMENT_TONE: Record<PaymentStatus, "neutral" | "good" | "warn" | "bad"> = {
  PENDING: "warn",
  SUCCEEDED: "good",
  FAILED: "bad",
  CANCELLED: "neutral",
};

export function PaymentLabel({
  method,
  status,
}: {
  method: string;
  status: PaymentStatus;
}) {
  const name = method === "COD" ? "Cash on delivery" : "Online (test)";
  return (
    <span className="inline-flex items-center gap-2">
      {name} <Badge tone={PAYMENT_TONE[status]}>{status.toLowerCase()}</Badge>
    </span>
  );
}
