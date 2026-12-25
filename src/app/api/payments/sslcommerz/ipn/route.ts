import { readNotification, settleAndNotify } from "@/lib/gateway-callbacks";

/**
 * Server-to-server notification (IPN). It reaches us even if the customer
 * closes the browser, and is verified exactly like the browser return, so
 * receiving it twice (or both) is harmless.
 */
export async function POST(request: Request) {
  const notification = await readNotification(request);
  if (!notification) return new Response("Ignored", { status: 200 });
  try {
    await settleAndNotify(notification);
    return new Response("OK", { status: 200 });
  } catch (error) {
    // A server error asks SSLCOMMERZ to send the notification again later.
    console.error(
      "Payment notification failed:",
      error instanceof Error ? error.message : "unknown",
    );
    return new Response("Error", { status: 500 });
  }
}
