import "./setup";

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { FieldError, UserFacingError } from "../../src/lib/action-result";
import { changeFulfillment } from "../../src/lib/admin-orders";
import {
  adjustStock,
  createProduct,
  deleteProduct,
  updateProduct,
} from "../../src/lib/admin-products";
import {
  createCategory,
  deleteCategory,
  setCategoryActive,
  updateCategory,
} from "../../src/lib/admin-categories";
import { findAdminById, getAdminAccess, promoteToAdmin } from "../../src/lib/admin-users";
import { placeOrder } from "../../src/lib/place-order";
import { getActiveCategories } from "../../src/lib/products";
import { prisma } from "../../src/lib/prisma";
import { createFixtures, rejectsWith, stockOf } from "./fixtures";

const fx = createFixtures();
let admin: { id: string; email: string };

before(async () => {
  await fx.setup();
  const id = await fx.createUser("admin", { role: "ADMIN" });
  admin = { id, email: `${id}@example.test` };
});
after(async () => {
  if (categoryIds.length > 0) {
    await prisma.product.deleteMany({ where: { categoryId: { in: categoryIds } } });
    await prisma.auditLog.deleteMany({ where: { entityId: { in: categoryIds } } });
    await prisma.category.deleteMany({ where: { id: { in: categoryIds } } });
  }
  await fx.cleanup();
});

const productInput = (name: string, overrides = {}) => ({
  name,
  slug: fx.id(name),
  sku: fx.id(name).toUpperCase(),
  summary: null,
  description: "Integration test product",
  priceTk: 1000,
  compareAtPriceTk: null,
  status: "ACTIVE" as const,
  isFeatured: false,
  categoryId: fx.categoryId,
  stockQuantity: 5,
  ...overrides,
});

const categoryIds: string[] = [];

async function makeCategory(name: string) {
  const category = await createCategory(admin, { name, description: null });
  categoryIds.push(category.id);
  return category;
}

const withoutStock = <T extends { stockQuantity: number }>(input: T) => {
  const { stockQuantity, ...rest } = input;
  void stockQuantity;
  return rest;
};

const auditCount = (entityId: string, action?: string) =>
  prisma.auditLog.count({ where: { entityId, ...(action ? { action } : {}) } });

describe("administrator role", () => {
  test("only a verified account with the ADMIN role passes", async () => {
    const customer = await fx.createUser("plain-customer");
    const unverified = await fx.createUser("unverified-admin", {
      role: "ADMIN",
      emailVerified: false,
    });

    assert.ok(await findAdminById(admin.id));
    assert.equal(await findAdminById(customer), null);
    assert.equal(await findAdminById(unverified), null);
    assert.equal(await findAdminById("does-not-exist"), null);
  });

  test("an administrator without two-factor is held back until it is on", async () => {
    const id = await fx.createUser("needs-2fa", { role: "ADMIN" });
    await prisma.user.update({ where: { id }, data: { twoFactorEnabled: false } });

    assert.deepEqual(await getAdminAccess(id), { status: "needs_two_factor" });
    assert.equal(await findAdminById(id), null);
    assert.ok(
      await findAdminById(id, false),
      "the requirement can be switched off explicitly",
    );

    await prisma.user.update({ where: { id }, data: { twoFactorEnabled: true } });
    assert.equal((await getAdminAccess(id)).status, "admin");
  });

  test("a customer never becomes an administrator by enabling two-factor", async () => {
    const id = await fx.createUser("customer-2fa");
    await prisma.user.update({ where: { id }, data: { twoFactorEnabled: true } });
    assert.deepEqual(await getAdminAccess(id), { status: "none" });
  });

  test("a demoted administrator loses access immediately", async () => {
    const id = await fx.createUser("demoted", { role: "ADMIN" });
    assert.ok(await findAdminById(id));
    await prisma.user.update({ where: { id }, data: { role: "CUSTOMER" } });
    assert.equal(await findAdminById(id), null);
  });

  test("promotion needs an existing verified account, is audited, and is repeatable", async () => {
    const id = await fx.createUser("to-promote");
    const email = `${id}@example.test`.toUpperCase();

    await rejectsWith(promoteToAdmin("nobody@example.test"), /No account/);
    const unverified = await fx.createUser("promote-unverified", {
      emailVerified: false,
    });
    await rejectsWith(promoteToAdmin(`${unverified}@example.test`), /not verified/);

    assert.deepEqual(await promoteToAdmin(email), { id, changed: true });
    assert.equal(
      await findAdminById(id),
      null,
      "a new admin must enable two-factor first",
    );
    assert.ok(await findAdminById(id, false));
    assert.equal(await auditCount(id, "user.promote_admin"), 1);
    assert.deepEqual(await promoteToAdmin(email), { id, changed: false });
    assert.equal(await auditCount(id, "user.promote_admin"), 1);
  });
});

describe("product management", () => {
  test("creating a product records an audit entry", async () => {
    const created = await createProduct(admin, productInput("create-ok"));
    assert.equal(await stockOf(created.id), 5);
    assert.equal(await auditCount(created.id, "product.create"), 1);
  });

  test("a duplicate slug or SKU names the offending field", async () => {
    await createProduct(admin, productInput("dup-source"));

    await assert.rejects(
      createProduct(admin, productInput("dup-a", { slug: fx.id("dup-source") })),
      (error) => error instanceof FieldError && error.field === "slug",
    );
    await assert.rejects(
      createProduct(
        admin,
        productInput("dup-b", { sku: fx.id("dup-source").toUpperCase() }),
      ),
      (error) => error instanceof FieldError && error.field === "sku",
    );
  });

  test("an unknown category is rejected", async () => {
    await assert.rejects(
      createProduct(admin, productInput("bad-category", { categoryId: "nope" })),
      (error) => error instanceof FieldError && error.field === "categoryId",
    );
  });

  test("an update audits only the fields that changed", async () => {
    const { id } = await createProduct(admin, productInput("update-diff"));
    const base = withoutStock(productInput("update-diff"));

    const result = await updateProduct(admin, id, {
      ...base,
      priceTk: 1200,
      status: "DRAFT",
    });
    assert.equal(result.changed, true);

    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: id, action: "product.update" },
    });
    const { changes } = entry.details as { changes: Record<string, unknown> };
    assert.deepEqual(Object.keys(changes).sort(), ["priceTk", "status"]);
    assert.deepEqual(changes.priceTk, { from: 1000, to: 1200 });
  });

  test("saving without changes writes no audit entry", async () => {
    const { id } = await createProduct(admin, productInput("no-op"));
    const base = withoutStock(productInput("no-op"));

    assert.equal((await updateProduct(admin, id, base)).changed, false);
    assert.equal(await auditCount(id, "product.update"), 0);
  });

  test("an update cannot take another product's slug", async () => {
    await createProduct(admin, productInput("slug-owner"));
    const { id } = await createProduct(admin, productInput("slug-thief"));
    const base = withoutStock(productInput("slug-thief"));

    await assert.rejects(
      updateProduct(admin, id, { ...base, slug: fx.id("slug-owner") }),
      (error) => error instanceof FieldError && error.field === "slug",
    );
  });
});

describe("stock adjustment", () => {
  const adjust = (productId: string, delta: number, reason = "Test") =>
    adjustStock(admin, { productId, delta, reason });

  test("adds and removes stock with an audit trail", async () => {
    const { id } = await createProduct(admin, productInput("adjust-basic"));
    await adjust(id, 10, "Delivery received");
    await adjust(id, -4, "Damaged");

    assert.equal(await stockOf(id), 11);
    const entries = await prisma.auditLog.findMany({
      where: { entityId: id, action: "product.stock_adjust" },
      orderBy: { createdAt: "asc" },
    });
    assert.deepEqual(
      entries.map((e) => (e.details as { from: number; to: number }).to),
      [15, 11],
    );
  });

  test("stock can never be taken below zero, and a refusal leaves no audit entry", async () => {
    const { id } = await createProduct(
      admin,
      productInput("adjust-floor", { stockQuantity: 2 }),
    );
    await rejectsWith(adjust(id, -3), /Only 2 in stock/);

    assert.equal(await stockOf(id), 2);
    assert.equal(await auditCount(id, "product.stock_adjust"), 0);
  });

  test("simultaneous removals can never oversell the remaining stock", async () => {
    const { id } = await createProduct(
      admin,
      productInput("adjust-race", { stockQuantity: 5 }),
    );

    const outcomes = await Promise.allSettled(
      Array.from({ length: 10 }, () => adjust(id, -1)),
    );

    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 5);
    for (const outcome of outcomes) {
      if (outcome.status === "rejected")
        assert.ok(outcome.reason instanceof UserFacingError);
    }
    assert.equal(await stockOf(id), 0);
    assert.equal(await auditCount(id, "product.stock_adjust"), 5);
  });

  test("stock cannot exceed the maximum level", async () => {
    const { id } = await createProduct(
      admin,
      productInput("adjust-max", { stockQuantity: 999_990 }),
    );
    await rejectsWith(adjust(id, 50), /maximum/);
    assert.equal(await stockOf(id), 999_990);
  });

  test("a stock change does not disturb a customer's reservation", async () => {
    const { id } = await createProduct(
      admin,
      productInput("adjust-vs-order", { stockQuantity: 3 }),
    );
    const buyer = await fx.createUser("adjust-buyer");
    await fx.fillCart(buyer, id, 2);
    await placeOrder(buyer, fx.checkoutInput());
    await adjust(id, 10);
    assert.equal(await stockOf(id), 11);
  });
});

describe("order fulfilment", () => {
  async function confirmedCodOrder(name: string, stock = 5, quantity = 2) {
    const buyer = await fx.createUser(`${name}-buyer`);
    const productId = await fx.createProduct(`${name}-product`, stock);
    await fx.fillCart(buyer, productId, quantity);
    const placed = await placeOrder(buyer, fx.checkoutInput());
    return { orderId: placed.id, productId };
  }

  const move = (
    orderId: string,
    to: Parameters<typeof changeFulfillment>[1]["to"],
    note = "",
  ) => changeFulfillment(admin, { orderId, to, note });

  const orderOf = (orderId: string) =>
    prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: true },
    });

  test("a cash-on-delivery order is paid only when it is delivered", async () => {
    const { orderId } = await confirmedCodOrder("flow");

    await move(orderId, "PROCESSING");
    await move(orderId, "SHIPPED");
    assert.equal((await orderOf(orderId)).payments[0].status, "PENDING");

    await move(orderId, "DELIVERED");
    const order = await orderOf(orderId);
    assert.equal(order.fulfillmentStatus, "DELIVERED");
    assert.equal(order.status, "CONFIRMED");
    assert.equal(order.payments[0].status, "SUCCEEDED");
    assert.equal(await auditCount(orderId, "order.fulfillment"), 3);
  });

  test("steps cannot be skipped and finished orders cannot move", async () => {
    const { orderId } = await confirmedCodOrder("skip");
    await rejectsWith(move(orderId, "SHIPPED"), /isn't allowed/);
    await rejectsWith(move(orderId, "DELIVERED"), /isn't allowed/);

    await move(orderId, "PROCESSING");
    await move(orderId, "SHIPPED");
    await move(orderId, "DELIVERED");
    await rejectsWith(move(orderId, "CANCELLED", "Too late"), /isn't allowed/);
  });

  test("cancelling restocks exactly once and records the reason", async () => {
    const { orderId, productId } = await confirmedCodOrder("cancel", 5, 2);
    assert.equal(await stockOf(productId), 3);

    await rejectsWith(move(orderId, "CANCELLED", ""), /reason/);
    await move(orderId, "CANCELLED", "Customer asked to cancel");

    const order = await orderOf(orderId);
    assert.equal(order.status, "CANCELLED");
    assert.equal(order.payments[0].status, "CANCELLED");
    assert.equal(await stockOf(productId), 5);

    await rejectsWith(move(orderId, "CANCELLED", "Again"), /Only confirmed/);
    assert.equal(await stockOf(productId), 5, "a repeat must not restock again");
  });

  test("two administrators cancelling at once restock only once", async () => {
    const { orderId, productId } = await confirmedCodOrder("cancel-race", 5, 2);

    const outcomes = await Promise.allSettled([
      move(orderId, "CANCELLED", "Admin A"),
      move(orderId, "CANCELLED", "Admin B"),
      move(orderId, "CANCELLED", "Admin C"),
    ]);

    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1);
    assert.equal(await stockOf(productId), 5);
    assert.equal(await auditCount(orderId, "order.fulfillment"), 1);
  });

  test("a shipped order cannot be cancelled", async () => {
    const { orderId, productId } = await confirmedCodOrder("ship-cancel");
    await move(orderId, "PROCESSING");
    await move(orderId, "SHIPPED");
    await rejectsWith(move(orderId, "CANCELLED", "Too late"), /isn't allowed/);
    assert.equal(await stockOf(productId), 3);
  });

  test("an order still waiting for online payment cannot be advanced", async () => {
    const buyer = await fx.createUser("pending-buyer");
    const productId = await fx.createProduct("pending-product", 5);
    await fx.fillCart(buyer, productId, 1);
    const placed = await placeOrder(
      buyer,
      fx.checkoutInput({ paymentMethod: "SIMULATED_ONLINE" }),
    );

    await rejectsWith(move(placed.id, "PROCESSING"), /Only confirmed/);
  });

  test("cancelling an already paid online order flags a manual refund", async () => {
    const buyer = await fx.createUser("refund-buyer");
    const productId = await fx.createProduct("refund-product", 5);
    await fx.fillCart(buyer, productId, 1);
    const placed = await placeOrder(
      buyer,
      fx.checkoutInput({ paymentMethod: "SIMULATED_ONLINE" }),
    );
    await prisma.order.update({
      where: { id: placed.id },
      data: { status: "CONFIRMED" },
    });
    await prisma.paymentAttempt.updateMany({
      where: { orderId: placed.id },
      data: { status: "SUCCEEDED" },
    });

    const result = await move(placed.id, "CANCELLED", "Out of stock at supplier");
    assert.equal(result.refundRequired, true);
    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: placed.id },
    });
    assert.equal((entry.details as { refundRequired: boolean }).refundRequired, true);
  });

  test("returned goods are not restocked automatically", async () => {
    const { orderId, productId } = await confirmedCodOrder("returned", 5, 2);
    await move(orderId, "PROCESSING");
    await move(orderId, "SHIPPED");
    await move(orderId, "DELIVERY_FAILED");
    await move(orderId, "RETURNED");

    assert.equal(await stockOf(productId), 3);
    assert.equal((await orderOf(orderId)).payments[0].status, "CANCELLED");
  });
});

describe("permanent product deletion", () => {
  const fakeStorage = () => {
    const removed: string[][] = [];
    return {
      removed,
      storage: {
        upload: async () => undefined,
        remove: async (paths: string[]) => void removed.push(paths),
      },
    };
  };

  const archived = (name: string) =>
    createProduct(admin, productInput(name, { status: "ARCHIVED" }));

  test("only archived products can be deleted", async () => {
    const live = await createProduct(admin, productInput("del-live"));
    const draft = await createProduct(
      admin,
      productInput("del-draft", { status: "DRAFT" }),
    );

    await rejectsWith(deleteProduct(admin, null, live.id), /Only archived/);
    await rejectsWith(deleteProduct(admin, null, draft.id), /Only archived/);
    assert.ok(await prisma.product.findUnique({ where: { id: live.id } }));
    assert.equal(await auditCount(live.id, "product.delete"), 0);
  });

  test("an archived product is removed with its carts, images and stock record, and audited", async () => {
    const { id } = await archived("del-clean");
    const shopper = await fx.createUser("del-shopper");
    const cart = await prisma.cart.create({ data: { userId: shopper } });
    await prisma.cartItem.create({
      data: { cartId: cart.id, productId: id, quantity: 2 },
    });
    await prisma.productImage.createMany({
      data: [
        { productId: id, path: `products/${id}/a.jpg`, alt: "a", position: 0 },
        { productId: id, path: `products/${id}/b.jpg`, alt: "b", position: 1 },
      ],
    });
    const { storage, removed } = fakeStorage();

    await deleteProduct(admin, storage, id);

    assert.equal(await prisma.product.findUnique({ where: { id } }), null);
    assert.equal(await prisma.cartItem.count({ where: { productId: id } }), 0);
    assert.equal(await prisma.productImage.count({ where: { productId: id } }), 0);
    assert.deepEqual(removed.flat().sort(), [
      `products/${id}/a.jpg`,
      `products/${id}/b.jpg`,
    ]);

    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: id, action: "product.delete" },
    });
    assert.equal(entry.actorId, admin.id);
    assert.deepEqual(
      { orders: 0, carts: 1, images: 2 },
      {
        orders: (entry.details as { orders: number }).orders,
        carts: (entry.details as { carts: number }).carts,
        images: (entry.details as { images: number }).images,
      },
    );
  });

  test("past orders keep their history after the product is deleted", async () => {
    const { id } = await createProduct(
      admin,
      productInput("del-ordered", { stockQuantity: 5 }),
    );
    const buyer = await fx.createUser("del-ordered-buyer");
    await fx.fillCart(buyer, id, 2);
    const placed = await placeOrder(buyer, fx.checkoutInput());
    await prisma.product.update({ where: { id }, data: { status: "ARCHIVED" } });

    await deleteProduct(admin, null, id);

    const items = await prisma.orderItem.findMany({ where: { orderId: placed.id } });
    assert.equal(items.length, 1);
    assert.equal(items[0].productNameSnapshot, "del-ordered");
    assert.equal(items[0].quantity, 2);
    assert.equal(items[0].unitPriceTk, 1000);
    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: id, action: "product.delete" },
    });
    assert.equal((entry.details as { orders: number }).orders, 1);

    // Cancelling the old order still works (there is just no stock row left to restore).
    await changeFulfillment(admin, {
      orderId: placed.id,
      to: "CANCELLED",
      note: "Customer request",
    });
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: placed.id } })).status,
      "CANCELLED",
    );
  });

  test("deleting twice, or at the same moment, succeeds only once", async () => {
    const { id } = await archived("del-twice");
    await rejectsWith(
      (async () => {
        await deleteProduct(admin, null, id);
        await deleteProduct(admin, null, id);
      })(),
      /no longer exists/,
    );

    const raced = await archived("del-race");
    const outcomes = await Promise.allSettled([
      deleteProduct(admin, null, raced.id),
      deleteProduct(admin, null, raced.id),
      deleteProduct(admin, null, raced.id),
    ]);
    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1);
    assert.equal(await auditCount(raced.id, "product.delete"), 1);
  });
});

describe("category management", () => {
  test("creates categories with generated unique slugs and an audit entry", async () => {
    const prefix = fx.id("category");
    const first = await makeCategory(`${prefix} Café Power`);
    const second = await makeCategory(`${prefix} Cafe Power`);

    assert.equal(first.slug, `${prefix.toLowerCase().replaceAll("_", "-")}-cafe-power`);
    assert.equal(second.slug, `${first.slug}-2`);
    assert.equal(await auditCount(first.id, "category.create"), 1);
  });

  test("renaming leaves the URL slug alone unless an admin edits it", async () => {
    const category = await makeCategory(fx.id("original-category"));
    const renamed = await updateCategory(admin, category.id, {
      name: fx.id("renamed-category"),
      slug: category.slug,
      description: "Updated category description",
    });
    assert.equal(renamed.slug, category.slug);

    const changedSlug = `${category.slug}-updated`;
    const edited = await updateCategory(admin, category.id, {
      name: fx.id("renamed-category"),
      slug: changedSlug,
      description: "Updated category description",
    });
    assert.equal(edited.slug, changedSlug);

    const slugOwner = await makeCategory(fx.id("slug-owner"));
    await assert.rejects(
      updateCategory(admin, category.id, {
        name: fx.id("renamed-category"),
        slug: slugOwner.slug,
        description: "Updated category description",
      }),
      (error) => error instanceof FieldError && error.field === "slug",
    );

    assert.equal(
      await prisma.auditLog.count({
        where: { entityId: category.id, action: "category.update" },
      }),
      2,
    );
  });

  test("archived categories cannot be assigned to new products", async () => {
    const category = await makeCategory(fx.id("archive-category"));
    const product = await createProduct(
      admin,
      productInput("category-archive-existing", { categoryId: category.id }),
    );

    await setCategoryActive(admin, category.id, false);
    const storefrontCategories = await getActiveCategories();
    assert.equal(
      storefrontCategories.some((item) => item.slug === category.slug),
      false,
    );

    await assert.rejects(
      createProduct(
        admin,
        productInput("category-archive-new", { categoryId: category.id }),
      ),
      (error) => error instanceof FieldError && error.field === "categoryId",
    );

    const base = withoutStock(
      productInput("category-archive-existing", { categoryId: category.id }),
    );
    const updated = await updateProduct(admin, product.id, { ...base, priceTk: 1100 });
    assert.equal(updated.changed, true);

    await setCategoryActive(admin, category.id, true);
    const restored = await prisma.category.findUniqueOrThrow({
      where: { id: category.id },
      select: { isActive: true },
    });
    assert.equal(restored.isActive, true);
  });

  test("prevents deleting a category in use and allows deleting an empty one", async () => {
    const inUse = await makeCategory(fx.id("category-in-use"));
    const product = await createProduct(
      admin,
      productInput("category-in-use-product", { categoryId: inUse.id }),
    );
    await assert.rejects(
      deleteCategory(admin, inUse.id),
      (error) => error instanceof UserFacingError && /product\(s\)/.test(error.message),
    );

    await prisma.product.delete({ where: { id: product.id } });
    const unused = await makeCategory(fx.id("empty-category"));
    await deleteCategory(admin, unused.id);
    assert.equal(await prisma.category.findUnique({ where: { id: unused.id } }), null);
  });
});
