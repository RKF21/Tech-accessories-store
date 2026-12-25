import { createHash } from "node:crypto";

import type { CheckoutInput } from "./checkout-validation";

/**
 * Bind a checkout idempotency key to the customer-supplied delivery and payment choices.
 * The order total is deliberately absent: prices, stock and delivery fees are
 * re-read from PostgreSQL inside the checkout transaction.
 */
export function createCheckoutFingerprint(input: CheckoutInput): string {
  const address = input.savedAddressId
    ? { savedAddressId: input.savedAddressId }
    : {
        recipientName: input.recipientName.trim(),
        phone: input.phone.trim(),
        addressLine1: input.addressLine1.trim(),
        addressLine2: input.addressLine2?.trim() ?? "",
        area: input.area.trim(),
        city: input.city.trim(),
        postalCode: input.postalCode?.trim() ?? "",
      };

  return createHash("sha256")
    .update(
      JSON.stringify({
        deliveryOptionId: input.deliveryOptionId,
        paymentMethod: input.paymentMethod,
        address,
      }),
    )
    .digest("hex");
}
