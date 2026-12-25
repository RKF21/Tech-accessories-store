import { orderIdForTransaction, readNotification, see } from "@/lib/gateway-callbacks";

/**
 * The customer's browser lands here when the payment page reports a "cancel".
 * Nothing is changed (anyone could post here); the order simply stays unpaid
 * until it is paid or its reservation runs out.
 */
export async function POST(request: Request) {
  const notification = await readNotification(request);
  const orderId = notification ? await orderIdForTransaction(notification.tranId) : null;
  return see(orderId ? `/checkout/payment/${orderId}?gateway=cancel` : "/");
}
