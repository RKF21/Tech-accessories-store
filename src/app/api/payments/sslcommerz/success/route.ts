import {
  pathAfter,
  readNotification,
  see,
  settleAndNotify,
} from "@/lib/gateway-callbacks";

/**
 * SSLCOMMERZ sends the customer's browser here after payment. Arriving here
 * proves nothing: the payment is verified with the gateway before anything changes.
 */
export async function POST(request: Request) {
  const notification = await readNotification(request);
  if (!notification) return see("/");
  try {
    return see(pathAfter(await settleAndNotify(notification)));
  } catch (error) {
    console.error(
      "Payment return failed:",
      error instanceof Error ? error.message : "unknown",
    );
    return see("/account/orders");
  }
}
