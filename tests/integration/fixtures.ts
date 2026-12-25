import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

import { UserFacingError } from "../../src/lib/action-result";
import type { CheckoutInput } from "../../src/lib/checkout-validation";
import { prisma } from "../../src/lib/prisma";

export const addressFields = {
  recipientName: "Test Customer",
  phone: "01712345678",
  addressLine1: "House 12, Road 4",
  addressLine2: "",
  area: "Dhanmondi",
  city: "Dhaka",
  postalCode: "1209",
};

/**
 * Isolated, self-cleaning data for one test file. Every row id starts with
 * `itest_<run>_`, and `cleanup()` removes only rows created through it.
 */
export function createFixtures() {
  const run = randomUUID().slice(0, 8);
  const id = (name: string) => `itest_${run}_${name}`;
  const userIds: string[] = [];
  const productIds: string[] = [];
  let categoryId = "";
  let deliveryId = "";

  return {
    id,
    get deliveryId() {
      return deliveryId;
    },

    async setup() {
      process.env.ENABLE_SIMULATED_PAYMENT = "true";
      delete process.env.ENABLE_COD;
      categoryId = (
        await prisma.category.create({ data: { name: id("cat"), slug: id("cat") } })
      ).id;
      deliveryId = (
        await prisma.deliveryOption.create({
          data: {
            code: id("delivery"),
            name: "Test delivery",
            description: "Test",
            feeTk: 60,
          },
        })
      ).id;
    },

    async cleanup() {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
      await prisma.auditLog.deleteMany({
        where: { entityId: { startsWith: `itest_${run}_` } },
      });
      await prisma.order.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.product.deleteMany({
        where: { OR: [{ id: { in: productIds } }, { categoryId }] },
      });
      await prisma.deliveryOption.deleteMany({ where: { id: deliveryId } });
      await prisma.category.deleteMany({ where: { id: categoryId } });
      await prisma.$disconnect();
    },

    get categoryId() {
      return categoryId;
    },

    async createUser(
      name: string,
      options: { role?: "CUSTOMER" | "ADMIN"; emailVerified?: boolean } = {},
    ) {
      const userId = id(name);
      await prisma.user.create({
        data: {
          id: userId,
          name,
          email: `${userId}@example.test`,
          emailVerified: options.emailVerified ?? true,
          role: options.role ?? "CUSTOMER",
          // Test admins have two-factor on, as real ones must.
          twoFactorEnabled: options.role === "ADMIN",
        },
      });
      userIds.push(userId);
      return userId;
    },

    async createProduct(name: string, stockQuantity: number, priceTk = 1000) {
      const product = await prisma.product.create({
        data: {
          id: id(name),
          name,
          slug: id(name),
          sku: id(name).toUpperCase(),
          description: "Integration test product",
          priceTk,
          stockQuantity,
          status: "ACTIVE",
          categoryId,
        },
      });
      productIds.push(product.id);
      return product.id;
    },

    async fillCart(userId: string, productId: string, quantity: number) {
      const cart = await prisma.cart.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });
      await prisma.cartItem.create({ data: { cartId: cart.id, productId, quantity } });
    },

    checkoutInput(overrides: Partial<CheckoutInput> = {}): CheckoutInput {
      return {
        ...addressFields,
        savedAddressId: "",
        deliveryOptionId: deliveryId,
        paymentMethod: "COD",
        checkoutKey: randomUUID(),
        ...overrides,
      };
    },
  };
}

export const stockOf = async (productId: string) =>
  (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQuantity;

export async function rejectsWith(promise: Promise<unknown>, pattern: RegExp) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof UserFacingError, `expected UserFacingError, got ${error}`);
    assert.match(error.message, pattern);
    return true;
  });
}
