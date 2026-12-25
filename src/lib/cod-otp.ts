import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { UserFacingError } from "@/lib/action-result";
import { queueOrderEmail } from "@/lib/email-outbox";
import { expirePendingOrder } from "@/lib/expire-pending-orders";
import {
  OTP_MAX_ATTEMPTS,
  OTP_MAX_SENDS,
  OTP_RESEND_COOLDOWN_SECONDS,
  deriveOtp,
  isDemoSms,
  maskPhone,
  otpMatches,
} from "@/lib/otp";
import { withSerializableRetry } from "@/lib/prisma-transaction";
import { prisma } from "@/lib/prisma";

export type OtpResult =
  | { kind: "confirmed"; orderNumber: string }
  | { kind: "wrong_code"; attemptsLeft: number }
  | { kind: "locked" };

const serializable = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

/** What the confirmation screen needs. Only the owner of the order can read it. */
export async function getOtpState(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    select: {
      id: true,
      status: true,
      phone: true,
      expiresAt: true,
      otp: true,
      payments: { orderBy: { createdAt: "desc" }, take: 1, select: { method: true } },
    },
  });
  if (!order?.otp || order.payments[0]?.method !== "COD") return null;

  const resendAt = new Date(
    order.otp.lastSentAt.getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000,
  );
  return {
    maskedPhone: maskPhone(order.phone),
    expiresAt: order.expiresAt,
    attemptsLeft: Math.max(0, OTP_MAX_ATTEMPTS - order.otp.attempts),
    sendsLeft: Math.max(0, OTP_MAX_SENDS - order.otp.sends),
    resendAt,
    // Demo mode only: in production this code travels by SMS and is never shown.
    demoCode: isDemoSms() ? deriveOtp(order.id, order.otp.sends) : null,
  };
}

/**
 * Check the code a customer typed for their cash-on-delivery order. Wrong
 * guesses are counted and COMMITTED (so they cannot be undone by retrying) and
 * lock the code after a few tries, which makes guessing a 6-digit code futile.
 */
export async function confirmCodOrder(
  userId: string,
  input: { orderId: string; code: string },
): Promise<OtpResult> {
  const outcome = await withSerializableRetry(() =>
    prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: input.orderId, userId },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          expiresAt: true,
          otp: true,
          payments: { orderBy: { createdAt: "desc" }, take: 1, select: { method: true } },
        },
      });
      if (!order || !order.otp || order.payments[0]?.method !== "COD") {
        throw new UserFacingError("Order not found.");
      }
      if (order.status === "CONFIRMED") {
        return { kind: "confirmed", orderNumber: order.orderNumber } as const;
      }
      if (order.status === "CANCELLED") {
        throw new UserFacingError("This order was cancelled. Please place it again.");
      }
      if (order.expiresAt <= new Date()) return { kind: "expired" } as const;
      if (order.otp.attempts >= OTP_MAX_ATTEMPTS) return { kind: "locked" } as const;

      if (!otpMatches(deriveOtp(order.id, order.otp.sends), input.code)) {
        const updated = await tx.orderOtp.update({
          where: { orderId: order.id },
          data: { attempts: { increment: 1 } },
        });
        return updated.attempts >= OTP_MAX_ATTEMPTS
          ? ({ kind: "locked" } as const)
          : ({
              kind: "wrong_code",
              attemptsLeft: OTP_MAX_ATTEMPTS - updated.attempts,
            } as const);
      }

      const confirmed = await tx.order.updateMany({
        where: { id: order.id, status: "PENDING_PAYMENT" },
        data: { status: "CONFIRMED" },
      });
      if (confirmed.count !== 1)
        throw new UserFacingError("Order state changed. Please refresh.");
      await tx.orderOtp.update({
        where: { orderId: order.id },
        data: { verifiedAt: new Date() },
      });
      await queueOrderEmail(tx, order.id, "ORDER_CONFIRMED");
      return { kind: "confirmed", orderNumber: order.orderNumber } as const;
    }, serializable),
  );

  if (outcome.kind === "expired") {
    await expirePendingOrder(input.orderId);
    throw new UserFacingError(
      "The confirmation time ran out and the order was released. Please place it again.",
    );
  }
  return outcome;
}

/** Send a fresh code (a new code each time), within the resend limits. */
export async function resendOtp(
  userId: string,
  orderId: string,
): Promise<{ sendsLeft: number }> {
  return withSerializableRetry(() =>
    prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, userId, status: "PENDING_PAYMENT" },
        select: { expiresAt: true, otp: true },
      });
      if (!order?.otp)
        throw new UserFacingError("This order doesn't need a confirmation code.");
      if (order.expiresAt <= new Date()) {
        throw new UserFacingError(
          "The confirmation time ran out. Please place the order again.",
        );
      }
      if (order.otp.sends >= OTP_MAX_SENDS) {
        throw new UserFacingError(
          "You've used all code resends for this order. Please contact us.",
        );
      }
      const waitUntil =
        order.otp.lastSentAt.getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000;
      if (Date.now() < waitUntil) {
        throw new UserFacingError(
          "Please wait a few seconds before asking for another code.",
        );
      }

      const updated = await tx.orderOtp.update({
        where: { orderId },
        data: { sends: { increment: 1 }, attempts: 0, lastSentAt: new Date() },
      });
      return { sendsLeft: OTP_MAX_SENDS - updated.sends };
    }, serializable),
  );
}
