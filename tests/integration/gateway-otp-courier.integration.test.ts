import "./setup";

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { UserFacingError } from "../../src/lib/action-result";
import { bookCourier, cancelCourierBooking } from "../../src/lib/admin-courier";
import { changeFulfillment } from "../../src/lib/admin-orders";
import { confirmCodOrder, getOtpState, resendOtp } from "../../src/lib/cod-otp";
import { mockCourier, type CourierProvider } from "../../src/lib/courier";
import { flushEmailOutbox } from "../../src/lib/email-outbox";
import { settleGatewayPayment, startGatewayPayment } from "../../src/lib/gateway-payment";
import { OTP_MAX_ATTEMPTS, OTP_MAX_SENDS, deriveOtp } from "../../src/lib/otp";
import { placeOrder } from "../../src/lib/place-order";
import { prisma } from "../../src/lib/prisma";
import { getSslcommerzConfig } from "../../src/lib/sslcommerz";
import { createFixtures, rejectsWith, stockOf } from "./fixtures";

const fx = createFixtures();
let admin: { id: string; email: string };

const config = getSslcommerzConfig({
  SSLCOMMERZ_STORE_ID: "teststore",
  SSLCOMMERZ_STORE_PASSWORD: "secret",
});
const APP_URL = "http://localhost:3000";

before(async () => {
  await fx.setup();
  process.env.SSLCOMMERZ_STORE_ID = "teststore";
  process.env.SSLCOMMERZ_STORE_PASSWORD = "secret";
  const id = await fx.createUser("gw-admin", { role: "ADMIN" });
  admin = { id, email: `${id}@example.test` };
});
after(async () => {
  delete process.env.SSLCOMMERZ_STORE_ID;
  delete process.env.SSLCOMMERZ_STORE_PASSWORD;
  delete process.env.COD_REQUIRE_OTP;
  await fx.cleanup();
});

const json = (data: unknown) =>
  new Response(JSON.stringify(data), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

/** A stand-in for SSLCOMMERZ's two endpoints. */
function fakeGateway() {
  const sessions: Record<string, string>[] = [];
  const validations = new Map<string, Record<string, string>>();
  let refuseSessions = false;
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/gwprocess/v4/api.php")) {
      if (refuseSessions)
        return json({ status: "FAILED", failedreason: "store inactive" });
      const body = Object.fromEntries(new URLSearchParams(String(init?.body)));
      sessions.push(body);
      return json({
        status: "SUCCESS",
        GatewayPageURL: `https://sandbox.sslcommerz.com/pay/${body.tran_id}`,
        sessionkey: "k",
      });
    }
    if (url.includes("validationserverAPI.php")) {
      const valId = new URL(url).searchParams.get("val_id") ?? "";
      return json(validations.get(valId) ?? { status: "INVALID_TRANSACTION" });
    }
    throw new Error(`unexpected request ${url}`);
  }) as typeof fetch;
  return {
    fetchImpl,
    sessions,
    validations,
    refuse: () => void (refuseSessions = true),
    markPaid(
      valId: string,
      tranId: string,
      amountTk: number,
      extra: Record<string, string> = {},
    ) {
      validations.set(valId, {
        status: "VALID",
        tran_id: tranId,
        val_id: valId,
        amount: amountTk.toFixed(2),
        currency_type: "BDT",
        ...extra,
      });
    },
  };
}

async function onlineOrder(name: string) {
  const buyer = await fx.createUser(`${name}-buyer`);
  const productId = await fx.createProduct(`${name}-product`, 5, 1500);
  await fx.fillCart(buyer, productId, 2);
  const placed = await placeOrder(
    buyer,
    fx.checkoutInput({ paymentMethod: "SSLCOMMERZ" }),
  );
  return { buyer, productId, orderId: placed.id, totalTk: 1500 * 2 + 60 };
}

async function started(name: string) {
  const order = await onlineOrder(name);
  const gateway = fakeGateway();
  await startGatewayPayment(order.buyer, order.orderId, {
    appUrl: APP_URL,
    config,
    fetchImpl: gateway.fetchImpl,
  });
  const attempt = await prisma.paymentAttempt.findFirstOrThrow({
    where: { orderId: order.orderId, reference: { startsWith: "SSL-" } },
    orderBy: { createdAt: "desc" },
  });
  return { ...order, gateway, tranId: attempt.reference };
}

const emailsOf = (orderId: string) => prisma.emailOutbox.findMany({ where: { orderId } });
const orderStatus = async (orderId: string) =>
  (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status;

describe("SSLCOMMERZ online payment", () => {
  test("starting a payment creates a session with our callback URLs and the right amount", async () => {
    const { buyer, orderId, totalTk } = await onlineOrder("gw-start");
    const gateway = fakeGateway();

    const { gatewayUrl } = await startGatewayPayment(buyer, orderId, {
      appUrl: APP_URL,
      config,
      fetchImpl: gateway.fetchImpl,
    });

    assert.match(gatewayUrl, /^https:\/\/sandbox\.sslcommerz\.com\/pay\/SSL-/);
    const session = gateway.sessions[0];
    assert.equal(session.total_amount, `${totalTk}.00`);
    assert.equal(session.currency, "BDT");
    assert.equal(session.success_url, `${APP_URL}/api/payments/sslcommerz/success`);
    assert.equal(session.ipn_url, `${APP_URL}/api/payments/sslcommerz/ipn`);
    assert.equal(session.store_id, "teststore");
    assert.equal(await orderStatus(orderId), "PENDING_PAYMENT");
  });

  test("only the owner can start a payment, and only for an unpaid online order", async () => {
    const { buyer, orderId } = await onlineOrder("gw-owner");
    const stranger = await fx.createUser("gw-stranger");
    const gateway = fakeGateway();
    const deps = { appUrl: APP_URL, config, fetchImpl: gateway.fetchImpl };

    await rejectsWith(startGatewayPayment(stranger, orderId, deps), /not found/);

    const cod = await fx.createUser("gw-cod-buyer");
    const productId = await fx.createProduct("gw-cod-product", 5);
    await fx.fillCart(cod, productId, 1);
    const codOrder = await placeOrder(cod, fx.checkoutInput({ paymentMethod: "COD" }));
    await rejectsWith(
      startGatewayPayment(cod, codOrder.id, deps),
      /already paid|not placed with online/,
    );

    await prisma.order.update({
      where: { id: orderId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await rejectsWith(startGatewayPayment(buyer, orderId, deps), /run out/);
    assert.equal(
      gateway.sessions.length,
      0,
      "no session may be created in any refused case",
    );
  });

  test("a gateway failure marks the attempt failed and shows a plain message", async () => {
    const { buyer, orderId } = await onlineOrder("gw-refused");
    const gateway = fakeGateway();
    gateway.refuse();
    await rejectsWith(
      startGatewayPayment(buyer, orderId, {
        appUrl: APP_URL,
        config,
        fetchImpl: gateway.fetchImpl,
      }),
      /couldn't reach the payment gateway/,
    );
    const latest = await prisma.paymentAttempt.findFirstOrThrow({
      where: { orderId },
      orderBy: { createdAt: "desc" },
    });
    assert.equal(latest.status, "FAILED");
  });

  test("a verified payment confirms the order once and queues one email", async () => {
    const o = await started("gw-ok");
    o.gateway.markPaid("VAL1", o.tranId, o.totalTk);

    const first = await settleGatewayPayment(
      { tranId: o.tranId, valId: "VAL1" },
      { config, fetchImpl: o.gateway.fetchImpl },
    );
    assert.equal(first.kind, "confirmed");
    assert.equal(await orderStatus(o.orderId), "CONFIRMED");

    const attempt = await prisma.paymentAttempt.findUniqueOrThrow({
      where: { reference: o.tranId },
    });
    assert.equal(attempt.status, "SUCCEEDED");
    assert.equal(attempt.providerRef, "VAL1");

    const replay = await settleGatewayPayment(
      { tranId: o.tranId, valId: "VAL1" },
      { config, fetchImpl: o.gateway.fetchImpl },
    );
    assert.equal(replay.kind, "already_confirmed");
    assert.deepEqual(
      (await emailsOf(o.orderId)).map((e) => e.kind),
      ["ORDER_CONFIRMED"],
    );
  });

  test("the browser return and the notification arriving together confirm only once", async () => {
    const o = await started("gw-race");
    o.gateway.markPaid("VALR", o.tranId, o.totalTk);
    const deps = { config, fetchImpl: o.gateway.fetchImpl };

    const results = await Promise.all([
      settleGatewayPayment({ tranId: o.tranId, valId: "VALR" }, deps),
      settleGatewayPayment({ tranId: o.tranId, valId: "VALR" }, deps),
      settleGatewayPayment({ tranId: o.tranId, valId: "VALR" }, deps),
    ]);

    assert.equal(results.filter((r) => r.kind === "confirmed").length, 1);
    assert.equal((await emailsOf(o.orderId)).length, 1);
    assert.equal(await orderStatus(o.orderId), "CONFIRMED");
  });

  test("a forged or unverified notification changes nothing", async () => {
    const o = await started("gw-forged");
    const deps = { config, fetchImpl: o.gateway.fetchImpl };

    assert.equal(
      (await settleGatewayPayment({ tranId: o.tranId, valId: "FAKE" }, deps)).kind,
      "not_valid",
    );
    o.gateway.markPaid("VALX", "SSL-someone-elses", o.totalTk);
    assert.equal(
      (await settleGatewayPayment({ tranId: o.tranId, valId: "VALX" }, deps)).kind,
      "not_valid",
    );
    assert.equal(
      (await settleGatewayPayment({ tranId: "SSL-nope", valId: "VALX" }, deps)).kind,
      "unknown",
    );
    const cod = await prisma.paymentAttempt.findFirst({ where: { method: "COD" } });
    if (cod) {
      assert.equal(
        (await settleGatewayPayment({ tranId: cod.reference, valId: "VALX" }, deps)).kind,
        "unknown",
      );
    }

    assert.equal(await orderStatus(o.orderId), "PENDING_PAYMENT");
    assert.equal((await emailsOf(o.orderId)).length, 0);
  });

  test("a wrong amount or currency is flagged and never confirms the order", async () => {
    const o = await started("gw-amount");
    const deps = { config, fetchImpl: o.gateway.fetchImpl };

    o.gateway.markPaid("VAL_LOW", o.tranId, o.totalTk - 1);
    assert.equal(
      (await settleGatewayPayment({ tranId: o.tranId, valId: "VAL_LOW" }, deps)).kind,
      "mismatch",
    );
    o.gateway.markPaid("VAL_USD", o.tranId, o.totalTk, { currency_type: "USD" });
    assert.equal(
      (await settleGatewayPayment({ tranId: o.tranId, valId: "VAL_USD" }, deps)).kind,
      "mismatch",
    );

    assert.equal(await orderStatus(o.orderId), "PENDING_PAYMENT");
    const audit = await prisma.auditLog.findMany({
      where: { entityId: o.orderId, action: "payment.mismatch" },
    });
    assert.equal(audit.length, 2);
    assert.equal(audit[0].actorEmail, "system");
  });

  test("a payment that arrives after the reservation ran out is kept for a refund, not confirmed", async () => {
    const o = await started("gw-late");
    await prisma.order.update({
      where: { id: o.orderId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    o.gateway.markPaid("VALL", o.tranId, o.totalTk);

    const result = await settleGatewayPayment(
      { tranId: o.tranId, valId: "VALL" },
      { config, fetchImpl: o.gateway.fetchImpl },
    );

    assert.equal(result.kind, "late");
    assert.equal(await orderStatus(o.orderId), "CANCELLED");
    assert.equal(await stockOf(o.productId), 5, "stock went back exactly once");
    assert.equal(
      (await prisma.paymentAttempt.findUniqueOrThrow({ where: { reference: o.tranId } }))
        .status,
      "SUCCEEDED",
    );
    assert.equal(
      await prisma.auditLog.count({
        where: { entityId: o.orderId, action: "payment.after_cancellation" },
      }),
      1,
    );
    assert.equal((await emailsOf(o.orderId)).length, 0);
  });

  test("paying twice (two open sessions) confirms once and flags the second payment", async () => {
    const o = await started("gw-dup");
    const gateway = o.gateway;
    await startGatewayPayment(o.buyer, o.orderId, {
      appUrl: APP_URL,
      config,
      fetchImpl: gateway.fetchImpl,
    });
    const second = await prisma.paymentAttempt.findFirstOrThrow({
      where: { orderId: o.orderId, reference: { not: o.tranId }, method: "SSLCOMMERZ" },
      orderBy: { createdAt: "desc" },
    });
    gateway.markPaid("VD1", o.tranId, o.totalTk);
    gateway.markPaid("VD2", second.reference, o.totalTk);
    const deps = { config, fetchImpl: gateway.fetchImpl };

    assert.equal(
      (await settleGatewayPayment({ tranId: o.tranId, valId: "VD1" }, deps)).kind,
      "confirmed",
    );
    assert.equal(
      (await settleGatewayPayment({ tranId: second.reference, valId: "VD2" }, deps)).kind,
      "duplicate",
    );
    assert.equal(
      await prisma.auditLog.count({
        where: { entityId: o.orderId, action: "payment.duplicate" },
      }),
      1,
    );
    assert.equal((await emailsOf(o.orderId)).length, 1);
  });

  test("a customer cannot start more than the allowed number of sessions", async () => {
    const { buyer, orderId } = await onlineOrder("gw-cap");
    const gateway = fakeGateway();
    const deps = { appUrl: APP_URL, config, fetchImpl: gateway.fetchImpl };
    for (let i = 0; i < 4; i++) await startGatewayPayment(buyer, orderId, deps);
    await rejectsWith(
      startGatewayPayment(buyer, orderId, deps),
      /Too many payment attempts/,
    );
  });
});

describe("cash-on-delivery confirmation by one-time code", () => {
  async function otpOrder(name: string) {
    const buyer = await fx.createUser(`${name}-buyer`);
    const productId = await fx.createProduct(`${name}-product`, 5);
    await fx.fillCart(buyer, productId, 1);
    process.env.COD_REQUIRE_OTP = "true";
    try {
      const placed = await placeOrder(buyer, fx.checkoutInput({ paymentMethod: "COD" }));
      return { buyer, productId, orderId: placed.id, placed };
    } finally {
      delete process.env.COD_REQUIRE_OTP;
    }
  }

  test("the order waits for the code and sends no confirmation email yet", async () => {
    const { orderId, placed, productId } = await otpOrder("otp-wait");
    assert.equal(placed.status, "PENDING_PAYMENT");
    assert.equal(await stockOf(productId), 4, "stock is held while waiting");
    assert.equal((await emailsOf(orderId)).length, 0);
    assert.ok(await prisma.orderOtp.findUnique({ where: { orderId } }));
  });

  test("without the requirement, cash on delivery is confirmed at once as before", async () => {
    const buyer = await fx.createUser("otp-off-buyer");
    const productId = await fx.createProduct("otp-off-product", 5);
    await fx.fillCart(buyer, productId, 1);
    const placed = await placeOrder(buyer, fx.checkoutInput({ paymentMethod: "COD" }));
    assert.equal(placed.status, "CONFIRMED");
    assert.equal(await prisma.orderOtp.count({ where: { orderId: placed.id } }), 0);
  });

  test("the right code confirms the order, queues the email, and can be repeated safely", async () => {
    const { buyer, orderId } = await otpOrder("otp-ok");
    const code = deriveOtp(orderId, 1);

    const result = await confirmCodOrder(buyer, { orderId, code });
    assert.equal(result.kind, "confirmed");
    assert.equal(await orderStatus(orderId), "CONFIRMED");
    assert.deepEqual(
      (await emailsOf(orderId)).map((e) => e.kind),
      ["ORDER_CONFIRMED"],
    );

    assert.equal((await confirmCodOrder(buyer, { orderId, code })).kind, "confirmed");
    assert.equal((await emailsOf(orderId)).length, 1);
  });

  test("wrong guesses are counted for good and lock the code, even for the right answer", async () => {
    const { buyer, orderId } = await otpOrder("otp-lock");
    const good = deriveOtp(orderId, 1);
    const wrong = good === "000000" ? "111111" : "000000";

    for (let i = 1; i < OTP_MAX_ATTEMPTS; i++) {
      const miss = await confirmCodOrder(buyer, { orderId, code: wrong });
      assert.deepEqual(miss, { kind: "wrong_code", attemptsLeft: OTP_MAX_ATTEMPTS - i });
    }
    assert.equal((await confirmCodOrder(buyer, { orderId, code: wrong })).kind, "locked");
    assert.equal((await confirmCodOrder(buyer, { orderId, code: good })).kind, "locked");
    assert.equal(await orderStatus(orderId), "PENDING_PAYMENT");
  });

  test("only the owner can confirm, and an expired order cannot", async () => {
    const { buyer, orderId, productId } = await otpOrder("otp-owner");
    const stranger = await fx.createUser("otp-stranger");
    await rejectsWith(
      confirmCodOrder(stranger, { orderId, code: deriveOtp(orderId, 1) }),
      /not found/,
    );

    await prisma.order.update({
      where: { id: orderId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await rejectsWith(
      confirmCodOrder(buyer, { orderId, code: deriveOtp(orderId, 1) }),
      /ran out/,
    );
    assert.equal(await orderStatus(orderId), "CANCELLED");
    assert.equal(await stockOf(productId), 5, "the held stock was released");
  });

  test("a resend gives a new code, resets the guesses, and respects the limits", async () => {
    const { buyer, orderId } = await otpOrder("otp-resend");
    await rejectsWith(resendOtp(buyer, orderId), /wait a few seconds/);

    const past = () =>
      prisma.orderOtp.update({
        where: { orderId },
        data: { lastSentAt: new Date(Date.now() - 60_000) },
      });
    await confirmCodOrder(buyer, { orderId, code: "000000" }).catch(() => undefined);
    await past();
    const { sendsLeft } = await resendOtp(buyer, orderId);
    assert.equal(sendsLeft, OTP_MAX_SENDS - 2);
    assert.notEqual(deriveOtp(orderId, 1), deriveOtp(orderId, 2));
    assert.equal(
      (await prisma.orderOtp.findUniqueOrThrow({ where: { orderId } })).attempts,
      0,
    );

    assert.equal(
      (await confirmCodOrder(buyer, { orderId, code: deriveOtp(orderId, 1) })).kind,
      "wrong_code",
    );
    await past();
    await resendOtp(buyer, orderId);
    await past();
    await rejectsWith(resendOtp(buyer, orderId), /used all code resends/);
    assert.equal(
      (await confirmCodOrder(buyer, { orderId, code: deriveOtp(orderId, 3) })).kind,
      "confirmed",
    );
  });

  test("the screen state exposes the demo code only in demo mode, and only to the owner", async () => {
    const { buyer, orderId } = await otpOrder("otp-state");
    const stranger = await fx.createUser("otp-state-stranger");
    assert.equal(await getOtpState(stranger, orderId), null);

    assert.equal((await getOtpState(buyer, orderId))?.demoCode, null);
    process.env.SMS_PROVIDER = "demo";
    try {
      assert.equal((await getOtpState(buyer, orderId))?.demoCode, deriveOtp(orderId, 1));
    } finally {
      delete process.env.SMS_PROVIDER;
    }
    const state = await getOtpState(buyer, orderId);
    assert.match(state!.maskedPhone, /^•+678$/);
  });
});

describe("courier booking", () => {
  async function processingOrder(name: string) {
    const buyer = await fx.createUser(`${name}-buyer`);
    const productId = await fx.createProduct(`${name}-product`, 5);
    await fx.fillCart(buyer, productId, 1);
    const placed = await placeOrder(buyer, fx.checkoutInput());
    await changeFulfillment(admin, { orderId: placed.id, to: "PROCESSING", note: "" });
    return { orderId: placed.id, productId };
  }

  test("a processing order gets a tracking code, an audit entry, and the shipped email carries it", async () => {
    const { orderId } = await processingOrder("cr-ok");
    const { trackingCode } = await bookCourier(admin, mockCourier, orderId);
    assert.match(trackingCode, /^MOCK-/);

    const shipment = await prisma.shipment.findUniqueOrThrow({ where: { orderId } });
    assert.equal(shipment.status, "BOOKED");
    assert.equal(shipment.trackingCode, trackingCode);
    assert.equal(
      await prisma.auditLog.count({
        where: { entityId: orderId, action: "courier.book" },
      }),
      1,
    );

    await changeFulfillment(admin, { orderId, to: "SHIPPED", note: "" });
    const sent: string[] = [];
    await flushEmailOutbox({ sender: async (mail) => void sent.push(mail.text) });
    assert.ok(
      sent.some((text) => text.includes(trackingCode)),
      "the shipping email must show the tracking code",
    );
  });

  test("a courier is only booked for an order that is being processed", async () => {
    const buyer = await fx.createUser("cr-early-buyer");
    const productId = await fx.createProduct("cr-early-product", 5);
    await fx.fillCart(buyer, productId, 1);
    const placed = await placeOrder(buyer, fx.checkoutInput());
    await rejectsWith(bookCourier(admin, mockCourier, placed.id), /Start processing/);
    assert.equal(await prisma.shipment.count({ where: { orderId: placed.id } }), 0);
  });

  test("two administrators booking at once create one booking", async () => {
    const { orderId } = await processingOrder("cr-race");
    let calls = 0;
    const slow: CourierProvider = {
      id: "mock",
      label: "slow",
      createShipment: async () => {
        calls++;
        await new Promise((resolve) => setTimeout(resolve, 150));
        return { consignmentId: "C1", trackingCode: "T1" };
      },
    };
    const outcomes = await Promise.allSettled([
      bookCourier(admin, slow, orderId),
      bookCourier(admin, slow, orderId),
      bookCourier(admin, slow, orderId),
    ]);

    assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1);
    assert.equal(calls, 1, "the courier must be called only once");
    for (const o of outcomes)
      if (o.status === "rejected") assert.ok(o.reason instanceof UserFacingError);
  });

  test("when the courier fails nothing is left behind and the booking can be retried", async () => {
    const { orderId } = await processingOrder("cr-fail");
    const broken: CourierProvider = {
      id: "mock",
      label: "x",
      createShipment: async () => {
        throw new Error("courier down");
      },
    };
    await rejectsWith(bookCourier(admin, broken, orderId), /couldn't book/);
    assert.equal(await prisma.shipment.count({ where: { orderId } }), 0);
    assert.equal(
      (await bookCourier(admin, mockCourier, orderId)).trackingCode.startsWith("MOCK-"),
      true,
    );
  });

  test("an order with a booked courier cannot be cancelled until the booking is cancelled", async () => {
    const { orderId, productId } = await processingOrder("cr-cancel");
    await bookCourier(admin, mockCourier, orderId);
    await rejectsWith(
      changeFulfillment(admin, { orderId, to: "CANCELLED", note: "Customer asked" }),
      /Cancel the courier booking first/,
    );

    await cancelCourierBooking(admin, orderId);
    assert.equal(await prisma.shipment.count({ where: { orderId } }), 0);
    await changeFulfillment(admin, { orderId, to: "CANCELLED", note: "Customer asked" });
    assert.equal(await stockOf(productId), 5);
    await rejectsWith(cancelCourierBooking(admin, orderId), /no courier booking/);
  });
});
