"use server";

import { after } from "next/server";

import { fail, toActionResult, type ActionResult } from "@/lib/action-result";
import { z } from "zod";
import { getAppUrl } from "@/lib/app-url";
import { confirmCodOrder, resendOtp, type OtpResult } from "@/lib/cod-otp";
import { startGatewayPayment } from "@/lib/gateway-payment";
import { getCurrentSession } from "@/lib/auth-session";
import { checkoutSchema, paymentSimulationSchema } from "@/lib/checkout-validation";
import { flushEmailOutbox } from "@/lib/email-outbox";
import { expirePendingOrder } from "@/lib/expire-pending-orders";
import { placeOrder, type PlacedOrder } from "@/lib/place-order";
import { prisma } from "@/lib/prisma";
import {
  settleSimulatedPayment,
  type SimulatedPaymentResult,
} from "@/lib/simulated-payment";

export async function createCheckoutOrder(
  raw: unknown,
): Promise<ActionResult<PlacedOrder>> {
  const session = await getCurrentSession();
  if (!session?.user?.id) return fail("Sign in before placing an order.");

  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Check your delivery details.");
  }

  const result = await toActionResult(() => placeOrder(session.user.id, parsed.data));
  if (result.ok) after(() => flushEmailOutbox());
  return result;
}

export async function simulatePayment(
  raw: unknown,
): Promise<ActionResult<SimulatedPaymentResult>> {
  const session = await getCurrentSession();
  if (!session?.user?.id) return fail("Please sign in to continue.");

  const parsed = paymentSimulationSchema.safeParse(raw);
  if (!parsed.success) return fail("Invalid simulated payment request.");

  const result = await toActionResult(() =>
    settleSimulatedPayment(session.user.id, parsed.data),
  );
  if (result.ok) after(() => flushEmailOutbox());
  return result;
}

/**
 * Lets the checkout form resume an attempt whose response was lost
 * (refresh, network drop). Only the caller's own order can be found.
 */
export async function getCheckoutOrderByKey(
  raw: unknown,
): Promise<{ id: string; status: PlacedOrder["status"] } | null> {
  const session = await getCurrentSession();
  if (!session?.user?.id) return null;

  const key = checkoutSchema.shape.checkoutKey.safeParse(raw);
  if (!key.success) return null;

  const order = await prisma.order.findUnique({
    where: {
      userId_checkoutKey: { userId: session.user.id, checkoutKey: key.data },
    },
    select: { id: true, status: true, expiresAt: true },
  });
  if (!order) return null;

  if (order.status === "PENDING_PAYMENT" && order.expiresAt <= new Date()) {
    await expirePendingOrder(order.id);
    const updated = await prisma.order.findUnique({
      where: { id: order.id },
      select: { status: true },
    });
    return { id: order.id, status: updated?.status ?? "CANCELLED" };
  }

  return { id: order.id, status: order.status };
}

const orderIdSchema = z.string().min(1).max(100);

/** Start (or restart) an online payment and return the gateway page to send the customer to. */
export async function startGatewayPaymentAction(
  rawOrderId: unknown,
): Promise<ActionResult<{ url: string }>> {
  const session = await getCurrentSession();
  if (!session?.user?.id) return fail("Please sign in to continue.");
  const orderId = orderIdSchema.safeParse(rawOrderId);
  if (!orderId.success) return fail("Invalid order.");

  return toActionResult(async () => {
    const { gatewayUrl } = await startGatewayPayment(session.user.id, orderId.data, {
      appUrl: getAppUrl(),
    });
    return { url: gatewayUrl };
  });
}

const otpSchema = z.object({
  orderId: orderIdSchema,
  code: z.string().trim().min(4).max(8),
});

/** Check the one-time code for a cash-on-delivery order. */
export async function confirmCodOtpAction(
  raw: unknown,
): Promise<ActionResult<OtpResult>> {
  const session = await getCurrentSession();
  if (!session?.user?.id) return fail("Please sign in to continue.");
  const parsed = otpSchema.safeParse(raw);
  if (!parsed.success) return fail("Enter the code from your phone.");

  const result = await toActionResult(() =>
    confirmCodOrder(session.user.id, parsed.data),
  );
  if (result.ok && result.data.kind === "confirmed") after(() => flushEmailOutbox());
  return result;
}

/** Send a fresh code for a cash-on-delivery order. */
export async function resendCodOtpAction(
  rawOrderId: unknown,
): Promise<ActionResult<{ sendsLeft: number }>> {
  const session = await getCurrentSession();
  if (!session?.user?.id) return fail("Please sign in to continue.");
  const orderId = orderIdSchema.safeParse(rawOrderId);
  if (!orderId.success) return fail("Invalid order.");
  return toActionResult(() => resendOtp(session.user.id, orderId.data));
}
