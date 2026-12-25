import "./setup";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

import { UserFacingError } from "../../src/lib/action-result";
import { addressFields, createFixtures, rejectsWith, stockOf } from "./fixtures";
import { expirePendingOrder } from "../../src/lib/expire-pending-orders";
import { placeOrder } from "../../src/lib/place-order";
import { MAX_OPEN_PAYMENT_ORDERS, MAX_ORDERS_PER_HOUR } from "../../src/lib/store-limits";
import { prisma } from "../../src/lib/prisma";
import { settleSimulatedPayment } from "../../src/lib/simulated-payment";

const fx = createFixtures();
const { createUser, createProduct, fillCart, checkoutInput } = fx;

before(() => fx.setup());
after(() => fx.cleanup());

describe("placeOrder", () => {
  test("cash on delivery: confirmed at once, totals come from the database", async () => {
    const userId = await createUser("cod");
    const productId = await createProduct("cod-product", 5, 1500);
    await fillCart(userId, productId, 2);

    const placed = await placeOrder(userId, checkoutInput());
    assert.equal(placed.status, "CONFIRMED");

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: placed.id },
      include: { items: true, payments: true },
    });
    assert.equal(order.subtotalTk, 3000);
    assert.equal(order.deliveryFeeTk, 60);
    assert.equal(order.totalTk, 3060);
    assert.equal(order.payments[0].method, "COD");
    assert.equal(order.payments[0].status, "PENDING");
    assert.equal(await stockOf(productId), 3);
    assert.equal(await prisma.cartItem.count({ where: { cart: { userId } } }), 0);
  });

  test("online payment: waits in PENDING_PAYMENT with an expiry", async () => {
    const userId = await createUser("online");
    const productId = await createProduct("online-product", 5);
    await fillCart(userId, productId, 1);

    const placed = await placeOrder(
      userId,
      checkoutInput({ paymentMethod: "SIMULATED_ONLINE" }),
    );
    assert.equal(placed.status, "PENDING_PAYMENT");

    const order = await prisma.order.findUniqueOrThrow({ where: { id: placed.id } });
    const minutes = (order.expiresAt.getTime() - Date.now()) / 60_000;
    assert.ok(minutes > 28 && minutes <= 30, `expiry was ${minutes} minutes away`);
  });

  test("retrying the same checkout key returns the same order and reserves stock once", async () => {
    const userId = await createUser("replay");
    const productId = await createProduct("replay-product", 5);
    await fillCart(userId, productId, 1);
    const input = checkoutInput();

    const first = await placeOrder(userId, input);
    const second = await placeOrder(userId, input);

    assert.equal(second.id, first.id);
    assert.equal(await prisma.order.count({ where: { userId } }), 1);
    assert.equal(await stockOf(productId), 4);
  });

  test("two simultaneous submits with one key create exactly one order", async () => {
    const userId = await createUser("double-click");
    const productId = await createProduct("double-click-product", 5);
    await fillCart(userId, productId, 1);
    const input = checkoutInput();

    const [a, b] = await Promise.all([
      placeOrder(userId, input),
      placeOrder(userId, input),
    ]);

    assert.equal(a.id, b.id);
    assert.equal(await prisma.order.count({ where: { userId } }), 1);
    assert.equal(await stockOf(productId), 4);
  });

  test("reusing a key with different details is rejected", async () => {
    const userId = await createUser("tamper");
    const productId = await createProduct("tamper-product", 5);
    await fillCart(userId, productId, 1);
    const input = checkoutInput();
    await placeOrder(userId, input);

    await rejectsWith(
      placeOrder(userId, { ...input, addressLine1: "A different address 99" }),
      /different details/,
    );
    await rejectsWith(
      placeOrder(userId, { ...input, paymentMethod: "SIMULATED_ONLINE" }),
      /different details/,
    );
  });

  test("the last unit can be bought by only one of several simultaneous customers", async () => {
    const productId = await createProduct("last-unit", 2);
    const buyers = await Promise.all(
      ["r1", "r2", "r3", "r4", "r5"].map(async (name) => {
        const userId = await createUser(name);
        await fillCart(userId, productId, 1);
        return userId;
      }),
    );

    const outcomes = await Promise.allSettled(
      buyers.map((userId) => placeOrder(userId, checkoutInput())),
    );

    const succeeded = outcomes.filter((o) => o.status === "fulfilled");
    const rejected = outcomes.filter((o) => o.status === "rejected");
    assert.equal(succeeded.length, 2, "exactly the available stock may be sold");
    for (const outcome of rejected) {
      assert.ok(
        outcome.reason instanceof UserFacingError,
        `unexpected failure: ${outcome.reason}`,
      );
    }
    assert.equal(await stockOf(productId), 0);
  });

  test("another customer's saved address cannot be used", async () => {
    const owner = await createUser("addr-owner");
    const intruder = await createUser("addr-intruder");
    const saved = await prisma.address.create({
      data: { ...addressFields, userId: owner },
    });
    const productId = await createProduct("addr-product", 5);
    await fillCart(intruder, productId, 1);

    await rejectsWith(
      placeOrder(intruder, checkoutInput({ savedAddressId: saved.id })),
      /unavailable/,
    );
    assert.equal(await stockOf(productId), 5, "a rejected order must not reserve stock");
  });

  test("an empty cart and an inactive product are refused without side effects", async () => {
    const userId = await createUser("empty");
    await rejectsWith(placeOrder(userId, checkoutInput()), /cart is empty/);

    const productId = await createProduct("inactive-product", 5);
    await fillCart(userId, productId, 1);
    await prisma.product.update({
      where: { id: productId },
      data: { status: "ARCHIVED" },
    });
    await rejectsWith(placeOrder(userId, checkoutInput()), /no longer available/);
    assert.equal(await prisma.order.count({ where: { userId } }), 0);
  });

  test("online payment is refused when the simulator is not enabled", async () => {
    const userId = await createUser("sim-off");
    const productId = await createProduct("sim-off-product", 5);
    await fillCart(userId, productId, 1);

    process.env.ENABLE_SIMULATED_PAYMENT = "false";
    try {
      await rejectsWith(
        placeOrder(userId, checkoutInput({ paymentMethod: "SIMULATED_ONLINE" })),
        /not available/,
      );
    } finally {
      process.env.ENABLE_SIMULATED_PAYMENT = "true";
    }
    assert.equal(await stockOf(productId), 5);
  });

  test("order snapshots survive product edits and deletion", async () => {
    const userId = await createUser("snapshot");
    const productId = await createProduct("snapshot-product", 5, 2000);
    await fillCart(userId, productId, 1);
    const placed = await placeOrder(userId, checkoutInput());

    await prisma.product.update({
      where: { id: productId },
      data: { name: "Renamed", priceTk: 9999 },
    });
    await prisma.product.delete({ where: { id: productId } });

    const item = await prisma.orderItem.findFirstOrThrow({
      where: { orderId: placed.id },
    });
    assert.equal(item.productNameSnapshot, "snapshot-product");
    assert.equal(item.unitPriceTk, 2000);
  });
});

describe("order abuse limits", () => {
  async function placeFor(userId: string, productId: string, overrides = {}) {
    await fillCart(userId, productId, 1);
    return placeOrder(userId, checkoutInput(overrides));
  }

  test("an account cannot place more than the hourly number of orders", async () => {
    const userId = await createUser("cap-hour");
    const productId = await createProduct("cap-hour-product", 50);
    for (let i = 0; i < MAX_ORDERS_PER_HOUR; i++) await placeFor(userId, productId);

    await rejectsWith(placeFor(userId, productId), /several orders recently/);
    assert.equal(
      await stockOf(productId),
      50 - MAX_ORDERS_PER_HOUR,
      "a refused order reserves nothing",
    );
  });

  test("simultaneous orders cannot slip past the hourly limit", async () => {
    const userId = await createUser("cap-race");
    const productId = await createProduct("cap-race-product", 50);
    await fillCart(userId, productId, 1);
    const outcomes = await Promise.allSettled(
      Array.from({ length: MAX_ORDERS_PER_HOUR + 3 }, () =>
        placeOrder(userId, checkoutInput()),
      ),
    );
    const placed = await prisma.order.count({ where: { userId } });
    assert.ok(placed <= MAX_ORDERS_PER_HOUR, `${placed} orders were created`);
    for (const outcome of outcomes) {
      if (outcome.status === "rejected") {
        assert.ok(outcome.reason instanceof UserFacingError, String(outcome.reason));
      }
    }
  });

  test("too many unpaid online orders are refused, cash on delivery is not affected", async () => {
    const userId = await createUser("cap-open");
    const productId = await createProduct("cap-open-product", 50);
    for (let i = 0; i < MAX_OPEN_PAYMENT_ORDERS; i++) {
      await placeFor(userId, productId, { paymentMethod: "SIMULATED_ONLINE" });
    }
    await rejectsWith(
      placeFor(userId, productId, { paymentMethod: "SIMULATED_ONLINE" }),
      /unpaid orders waiting/,
    );
    // The refused attempt left the item in the cart, so it is not refilled.
    const cod = await placeOrder(userId, checkoutInput({ paymentMethod: "COD" }));
    assert.equal(cod.status, "CONFIRMED");
  });

  test("retrying the same checkout is not counted as a new order", async () => {
    const userId = await createUser("cap-replay");
    const productId = await createProduct("cap-replay-product", 50);
    await fillCart(userId, productId, 1);
    const input = checkoutInput();
    for (let i = 0; i < MAX_ORDERS_PER_HOUR + 2; i++) await placeOrder(userId, input);
    assert.equal(await prisma.order.count({ where: { userId } }), 1);
  });
});

describe("settleSimulatedPayment", () => {
  async function pendingOrder(name: string, stock = 5) {
    const userId = await createUser(name);
    const productId = await createProduct(`${name}-product`, stock);
    await fillCart(userId, productId, 1);
    const placed = await placeOrder(
      userId,
      checkoutInput({ paymentMethod: "SIMULATED_ONLINE" }),
    );
    return { userId, productId, orderId: placed.id };
  }

  const settle = (
    userId: string,
    orderId: string,
    outcome: "success" | "failure" | "cancel",
    requestKey = randomUUID(),
  ) => settleSimulatedPayment(userId, { orderId, outcome, requestKey });

  test("success confirms the order and records one succeeded payment", async () => {
    const { userId, orderId } = await pendingOrder("pay-ok");
    const result = await settle(userId, orderId, "success");
    assert.equal(result.status, "CONFIRMED");

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: true },
    });
    assert.equal(order.status, "CONFIRMED");
    assert.deepEqual(
      order.payments.map((p) => p.status),
      ["SUCCEEDED"],
    );
  });

  test("replaying the same request key changes nothing", async () => {
    const { userId, orderId } = await pendingOrder("pay-replay");
    const key = randomUUID();
    await settle(userId, orderId, "success", key);
    const again = await settle(userId, orderId, "success", key);
    assert.equal(again.status, "CONFIRMED");
    assert.equal(await prisma.paymentAttempt.count({ where: { orderId } }), 1);
  });

  test("two simultaneous identical requests confirm the order once", async () => {
    const { userId, orderId } = await pendingOrder("pay-race");
    const key = randomUUID();
    const [a, b] = await Promise.all([
      settle(userId, orderId, "success", key),
      settle(userId, orderId, "success", key),
    ]);
    assert.equal(a.status, "CONFIRMED");
    assert.equal(b.status, "CONFIRMED");
    const attempts = await prisma.paymentAttempt.findMany({ where: { orderId } });
    assert.deepEqual(
      attempts.map((p) => p.status),
      ["SUCCEEDED"],
    );
  });

  test("a failed payment leaves the order unpaid and can be retried", async () => {
    const { userId, orderId } = await pendingOrder("pay-retry");
    assert.equal((await settle(userId, orderId, "failure")).status, "PAYMENT_FAILED");
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status,
      "PENDING_PAYMENT",
    );

    assert.equal((await settle(userId, orderId, "success")).status, "CONFIRMED");
    const statuses = (await prisma.paymentAttempt.findMany({ where: { orderId } }))
      .map((p) => p.status)
      .sort();
    assert.deepEqual(statuses, ["FAILED", "SUCCEEDED"]);
  });

  test("cancelling releases stock exactly once, even when repeated", async () => {
    const { userId, productId, orderId } = await pendingOrder("pay-cancel");
    assert.equal(await stockOf(productId), 4);

    const key = randomUUID();
    assert.equal((await settle(userId, orderId, "cancel", key)).status, "CANCELLED");
    assert.equal(await stockOf(productId), 5);

    await settle(userId, orderId, "cancel", key);
    await settle(userId, orderId, "cancel");
    assert.equal(await stockOf(productId), 5, "stock must not be restored twice");
  });

  test("a paid order cannot be cancelled by replaying a cancel request", async () => {
    const { userId, productId, orderId } = await pendingOrder("pay-then-cancel");
    await settle(userId, orderId, "success");
    const result = await settle(userId, orderId, "cancel");
    assert.equal(result.status, "CONFIRMED");
    assert.equal(await stockOf(productId), 4);
  });

  test("another customer cannot settle someone else's order", async () => {
    const { orderId, productId } = await pendingOrder("pay-owner");
    const intruder = await createUser("pay-intruder");

    await rejectsWith(settle(intruder, orderId, "success"), /not found/);
    await rejectsWith(settle(intruder, orderId, "cancel"), /not found/);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    assert.equal(order.status, "PENDING_PAYMENT");
    assert.equal(await stockOf(productId), 4);
  });

  test("an expired reservation cannot be paid and its stock is released once", async () => {
    const { userId, productId, orderId } = await pendingOrder("pay-expired");
    await prisma.order.update({
      where: { id: orderId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const result = await settle(userId, orderId, "success");
    assert.equal(result.status, "CANCELLED");

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: true },
    });
    assert.equal(order.status, "CANCELLED");
    assert.ok(order.payments.every((p) => p.status === "CANCELLED"));
    assert.equal(await stockOf(productId), 5);
  });

  test("concurrent expiry workers restore stock only once", async () => {
    const { productId, orderId } = await pendingOrder("expiry-race");
    await prisma.order.update({
      where: { id: orderId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const results = await Promise.all([
      expirePendingOrder(orderId),
      expirePendingOrder(orderId),
      expirePendingOrder(orderId),
    ]);

    assert.equal(results.filter(Boolean).length, 1, "exactly one worker wins");
    assert.equal(await stockOf(productId), 5);
  });

  test("the simulator is refused when it is not enabled", async () => {
    const { userId, orderId } = await pendingOrder("pay-disabled");
    process.env.ENABLE_SIMULATED_PAYMENT = "false";
    try {
      await rejectsWith(settle(userId, orderId, "success"), /not available/);
    } finally {
      process.env.ENABLE_SIMULATED_PAYMENT = "true";
    }
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status,
      "PENDING_PAYMENT",
    );
  });
});

describe("database integrity constraints", () => {
  test("stock can never go negative, whatever the application does", async () => {
    const productId = await createProduct("constraint-product", 1);
    await assert.rejects(
      prisma.product.update({ where: { id: productId }, data: { stockQuantity: -1 } }),
    );
    assert.equal(await stockOf(productId), 1);
  });
});
