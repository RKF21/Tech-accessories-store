import "server-only";

import { after } from "next/server";

import { getAppUrl } from "@/lib/app-url";
import { flushEmailOutbox } from "@/lib/email-outbox";
import { settleGatewayPayment, type GatewayOutcome } from "@/lib/gateway-payment";
import { prisma } from "@/lib/prisma";

const MAX_BODY_BYTES = 20_000;

/** Browser redirect (303) to one of our own pages. */
export const see = (path: string) => Response.redirect(new URL(path, getAppUrl()), 303);

/**
 * Read the two identifiers SSLCOMMERZ posts. They are only lookup keys: the
 * payment is confirmed by asking the gateway, never by trusting this body.
 */
export async function readNotification(request: Request) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return null;
  try {
    const form = await request.formData();
    const tranId = String(form.get("tran_id") ?? "").slice(0, 100);
    const valId = String(form.get("val_id") ?? "").slice(0, 100);
    return tranId ? { tranId, valId } : null;
  } catch {
    return null;
  }
}

/** Where to send the customer after the gateway has finished with them. */
export function pathAfter(outcome: GatewayOutcome): string {
  switch (outcome.kind) {
    case "confirmed":
    case "already_confirmed":
      return `/checkout/success?order=${encodeURIComponent(outcome.orderNumber)}`;
    case "unknown":
      return "/";
    default:
      return `/checkout/payment/${outcome.orderId}?gateway=problem`;
  }
}

/** Confirm a payment and, if it newly confirmed an order, send its email afterwards. */
export async function settleAndNotify(notification: { tranId: string; valId: string }) {
  const outcome = await settleGatewayPayment(notification);
  if (outcome.kind === "confirmed") after(() => flushEmailOutbox());
  return outcome;
}

/** The order a transaction belongs to (used by the failure and cancel pages). */
export async function orderIdForTransaction(tranId: string) {
  const attempt = await prisma.paymentAttempt.findUnique({
    where: { reference: tranId },
    select: { orderId: true, method: true },
  });
  return attempt?.method === "SSLCOMMERZ" ? attempt.orderId : null;
}
