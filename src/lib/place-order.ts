import "server-only";

import { randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { UserFacingError } from "@/lib/action-result";
import { createCheckoutFingerprint } from "@/lib/checkout-fingerprint";
import { deliveryAddressSchema, type CheckoutInput } from "@/lib/checkout-validation";
import { queueOrderEmail } from "@/lib/email-outbox";
import { isOtpRequired } from "@/lib/otp";
import { isPaymentMethodEnabled } from "@/lib/payment-config";
import { withSerializableRetry } from "@/lib/prisma-transaction";
import { prisma } from "@/lib/prisma";
import {
  MAX_CART_LINES,
  MAX_DATABASE_INT,
  MAX_OPEN_PAYMENT_ORDERS,
  MAX_ORDERS_PER_HOUR,
  MAX_QUANTITY_PER_PRODUCT,
  RESERVATION_MINUTES,
} from "@/lib/store-limits";

const REFERENCE_PREFIX = {
  COD: "COD",
  SSLCOMMERZ: "SSL",
  SIMULATED_ONLINE: "SIM",
} as const;

export type PlacedOrder = {
  id: string;
  orderNumber: string;
  status: "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED";
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function assertMoney(value: number, message: string): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_DATABASE_INT) {
    throw new UserFacingError(message);
  }
}

/**
 * Create an order from the customer's saved cart.
 *
 * The browser only supplies delivery choices and an idempotency key. Prices,
 * stock, delivery fee and totals are always read from PostgreSQL inside one
 * Serializable transaction, and stock is reserved with a conditional update so
 * two customers can never both buy the last unit.
 *
 * - Online payment: order waits in PENDING_PAYMENT until the reservation
 *   expires or payment is confirmed.
 * - Cash on delivery: order is CONFIRMED immediately; payment stays PENDING
 *   until an administrator records delivery.
 */
export async function placeOrder(
  userId: string,
  input: CheckoutInput,
): Promise<PlacedOrder> {
  if (!isPaymentMethodEnabled(input.paymentMethod)) {
    throw new UserFacingError("This payment method is not available.");
  }

  const requestFingerprint = createCheckoutFingerprint(input);
  const isCod = input.paymentMethod === "COD";
  // Orders that must wait (online payment, or a cash-on-delivery order that
  // still needs its phone confirmation) hold their stock only for a while.
  const awaitsConfirmation = !isCod || isOtpRequired();

  const findPrior = () =>
    prisma.order.findUnique({
      where: { userId_checkoutKey: { userId, checkoutKey: input.checkoutKey } },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        requestFingerprint: true,
      },
    });

  const resolvePrior = (
    prior: NonNullable<Awaited<ReturnType<typeof findPrior>>>,
  ): PlacedOrder => {
    if (prior.requestFingerprint !== requestFingerprint) {
      throw new UserFacingError(
        "This checkout attempt was already used with different details. Refresh checkout to start a new attempt.",
      );
    }
    return { id: prior.id, orderNumber: prior.orderNumber, status: prior.status };
  };

  const create = () =>
    prisma.$transaction(
      async (tx): Promise<PlacedOrder> => {
        const prior = await tx.order.findUnique({
          where: {
            userId_checkoutKey: { userId, checkoutKey: input.checkoutKey },
          },
          select: {
            id: true,
            orderNumber: true,
            status: true,
            requestFingerprint: true,
          },
        });
        if (prior) return resolvePrior(prior);

        // Abuse guard. Counted inside the Serializable transaction, so two
        // simultaneous requests cannot both slip under the limit.
        const [recentOrders, openPaymentOrders] = await Promise.all([
          tx.order.count({
            where: { userId, createdAt: { gte: new Date(Date.now() - 60 * 60_000) } },
          }),
          awaitsConfirmation
            ? tx.order.count({ where: { userId, status: "PENDING_PAYMENT" } })
            : Promise.resolve(0),
        ]);
        if (recentOrders >= MAX_ORDERS_PER_HOUR) {
          throw new UserFacingError(
            "You've placed several orders recently. Please wait a while before placing another, or contact us if you need help.",
          );
        }
        if (openPaymentOrders >= MAX_OPEN_PAYMENT_ORDERS) {
          throw new UserFacingError(
            "You have unpaid orders waiting. Please complete or cancel them before starting another.",
          );
        }

        const cart = await tx.cart.findUnique({
          where: { userId },
          include: { items: true },
        });
        if (!cart || cart.items.length === 0) {
          throw new UserFacingError("Your cart is empty.");
        }
        if (cart.items.length > MAX_CART_LINES) {
          throw new UserFacingError("Your cart has too many items.");
        }

        const delivery = await tx.deliveryOption.findFirst({
          where: { id: input.deliveryOptionId, isActive: true },
        });
        if (!delivery) {
          throw new UserFacingError("Choose an available delivery option.");
        }
        assertMoney(delivery.feeTk, "The selected delivery fee is invalid.");

        let address: Record<string, string | null | undefined> = {
          recipientName: input.recipientName,
          phone: input.phone,
          addressLine1: input.addressLine1,
          addressLine2: input.addressLine2 || null,
          area: input.area,
          city: input.city,
          postalCode: input.postalCode || null,
        };

        if (input.savedAddressId) {
          // Ownership is part of the query: another user's address ID is
          // indistinguishable from a missing one.
          const saved = await tx.address.findFirst({
            where: { id: input.savedAddressId, userId },
            select: {
              recipientName: true,
              phone: true,
              addressLine1: true,
              addressLine2: true,
              area: true,
              city: true,
              postalCode: true,
            },
          });
          if (!saved) {
            throw new UserFacingError("The selected saved address is unavailable.");
          }
          address = saved;
        }

        const validatedAddress = deliveryAddressSchema.safeParse(address);
        if (!validatedAddress.success) {
          throw new UserFacingError(
            "The selected delivery address is incomplete or invalid. Please update it.",
          );
        }

        const productIds = cart.items.map((item) => item.productId);
        const products = await tx.product.findMany({
          where: { id: { in: productIds }, status: "ACTIVE" },
          select: {
            id: true,
            name: true,
            sku: true,
            priceTk: true,
            stockQuantity: true,
          },
        });
        const productsById = new Map(products.map((p) => [p.id, p]));

        let subtotalTk = 0;
        const lines = cart.items.map((item) => {
          const product = productsById.get(item.productId);
          if (!product) {
            throw new UserFacingError(
              "One or more products are no longer available. Refresh your cart.",
            );
          }
          if (
            !Number.isSafeInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > MAX_QUANTITY_PER_PRODUCT
          ) {
            throw new UserFacingError("A cart quantity is invalid. Update your cart.");
          }
          if (product.stockQuantity < item.quantity) {
            throw new UserFacingError(
              `${product.name} no longer has enough stock. Update your cart.`,
            );
          }

          const lineTotalTk = product.priceTk * item.quantity;
          assertMoney(product.priceTk, "Order total is outside the supported range.");
          assertMoney(lineTotalTk, "Order total is outside the supported range.");
          subtotalTk += lineTotalTk;
          assertMoney(subtotalTk, "Order subtotal is outside the supported range.");

          return {
            productId: product.id,
            productNameSnapshot: product.name,
            skuSnapshot: product.sku,
            unitPriceTk: product.priceTk,
            quantity: item.quantity,
            lineTotalTk,
          };
        });

        const totalTk = subtotalTk + delivery.feeTk;
        assertMoney(totalTk, "Unable to calculate this order total.");

        // Conditional decrement: it only succeeds while enough stock remains.
        for (const line of lines) {
          const reserved = await tx.product.updateMany({
            where: {
              id: line.productId,
              status: "ACTIVE",
              stockQuantity: { gte: line.quantity },
            },
            data: { stockQuantity: { decrement: line.quantity } },
          });
          if (reserved.count !== 1) {
            throw new UserFacingError(
              `${line.productNameSnapshot} just went out of stock. Review your cart.`,
            );
          }
        }

        const now = new Date();
        const order = await tx.order.create({
          data: {
            orderNumber: `NX-${Date.now().toString(36).toUpperCase()}-${randomUUID()
              .slice(0, 8)
              .toUpperCase()}`,
            userId,
            deliveryOptionId: delivery.id,
            ...validatedAddress.data,
            deliveryNameSnapshot: delivery.name,
            deliveryFeeTk: delivery.feeTk,
            subtotalTk,
            totalTk,
            checkoutKey: input.checkoutKey,
            requestFingerprint,
            status: awaitsConfirmation ? "PENDING_PAYMENT" : "CONFIRMED",
            // Only PENDING_PAYMENT orders are ever expired.
            expiresAt: awaitsConfirmation
              ? new Date(now.getTime() + RESERVATION_MINUTES * 60_000)
              : now,
            items: { create: lines },
            payments: {
              create: {
                method: input.paymentMethod,
                status: "PENDING",
                reference: `${REFERENCE_PREFIX[input.paymentMethod]}-${randomUUID()}`,
                idempotencyKey: `PAY-${userId}-${input.checkoutKey}`,
              },
            },
          },
          select: { id: true, orderNumber: true, status: true },
        });

        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        if (isCod && awaitsConfirmation)
          await tx.orderOtp.create({ data: { orderId: order.id } });
        // The confirmation email goes out once the order is really confirmed.
        if (order.status === "CONFIRMED")
          await queueOrderEmail(tx, order.id, "ORDER_CONFIRMED");
        return order;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5_000,
        timeout: 10_000,
      },
    );

  try {
    return await withSerializableRetry(create);
  } catch (error) {
    // A simultaneous request with the same key can win the insert. Return its
    // order only if the request payload is identical.
    if (isUniqueConstraintError(error)) {
      const prior = await findPrior();
      if (prior) return resolvePrior(prior);
    }
    throw error;
  }
}
