import assert from "node:assert/strict";
import test from "node:test";

import { getCourierProvider, mockCourier } from "../../src/lib/courier";
import { renderOrderEmail, type OrderEmailData } from "../../src/lib/email-templates";
import { deriveOtp, isOtpRequired, maskPhone, otpMatches } from "../../src/lib/otp";
import { getEnabledPaymentMethods } from "../../src/lib/payment-config";
import {
  LIVE_URL,
  SANDBOX_URL,
  createSession,
  getSslcommerzConfig,
  validatePayment,
} from "../../src/lib/sslcommerz";

const creds = { SSLCOMMERZ_STORE_ID: "store1", SSLCOMMERZ_STORE_PASSWORD: "pw1" };
const config = getSslcommerzConfig(creds)!;
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
const asFetch = (fn: (url: string, init?: RequestInit) => Promise<Response>) =>
  fn as unknown as typeof fetch;

test("the gateway is off without both credentials, sandbox by default, live only on exact opt-in", () => {
  assert.equal(getSslcommerzConfig({}), null);
  assert.equal(getSslcommerzConfig({ SSLCOMMERZ_STORE_ID: "x" }), null);
  assert.equal(getSslcommerzConfig(creds)?.baseUrl, SANDBOX_URL);
  assert.equal(getSslcommerzConfig(creds)?.live, false);
  for (const mode of ["LIVE", "production", "true", ""]) {
    assert.equal(
      getSslcommerzConfig({ ...creds, SSLCOMMERZ_MODE: mode })?.live,
      false,
      mode,
    );
  }
  const live = getSslcommerzConfig({ ...creds, SSLCOMMERZ_MODE: "live" });
  assert.equal(live?.live, true);
  assert.equal(live?.baseUrl, LIVE_URL);
  assert.equal(
    getSslcommerzConfig({ ...creds, SSLCOMMERZ_BASE_URL: "http://localhost:9/" })
      ?.baseUrl,
    "http://localhost:9",
  );
});

test("online payment appears as a checkout method only when configured", () => {
  assert.deepEqual(getEnabledPaymentMethods({}), ["COD"]);
  assert.deepEqual(getEnabledPaymentMethods(creds), ["COD", "SSLCOMMERZ"]);
  assert.deepEqual(getEnabledPaymentMethods({ SSLCOMMERZ_STORE_ID: "x" }), ["COD"]);
});

const sessionInput = {
  tranId: "SSL-1",
  amountTk: 2590,
  successUrl: "https://shop.example/s",
  failUrl: "https://shop.example/f",
  cancelUrl: "https://shop.example/c",
  ipnUrl: "https://shop.example/i",
  customer: {
    name: "A",
    email: "a@b.c",
    phone: "017",
    address: "Road 1",
    city: "Dhaka",
    postalCode: "",
  },
  description: "NEXORA order",
  itemCount: 3,
};

test("a payment session sends the order's real amount, currency and our callback URLs", async () => {
  let seen: URLSearchParams | undefined;
  const session = await createSession(
    config,
    sessionInput,
    asFetch(async (_url, init) => {
      seen = new URLSearchParams(String(init?.body));
      return reply({
        status: "SUCCESS",
        GatewayPageURL: "https://pay.example/abc",
        sessionkey: "sk",
      });
    }),
  );

  assert.equal(session.gatewayUrl, "https://pay.example/abc");
  assert.equal(seen?.get("total_amount"), "2590.00");
  assert.equal(seen?.get("currency"), "BDT");
  assert.equal(seen?.get("tran_id"), "SSL-1");
  assert.equal(seen?.get("store_id"), "store1");
  assert.equal(seen?.get("cus_postcode"), "1000", "an empty postcode gets a placeholder");
});

test("a refused or broken session is an error, never a half-working redirect", async () => {
  await assert.rejects(
    createSession(
      config,
      sessionInput,
      asFetch(async () => reply({ status: "FAILED", failedreason: "inactive store" })),
    ),
    /inactive store/,
  );
  await assert.rejects(
    createSession(
      config,
      sessionInput,
      asFetch(async () => reply({ status: "SUCCESS" })),
    ),
    /refused/,
  );
  await assert.rejects(
    createSession(
      config,
      sessionInput,
      asFetch(async () => reply({}, 500)),
    ),
    /HTTP 500/,
  );
});

test("validation answers are normalised to paisa so money is never compared as a float", async () => {
  const result = await validatePayment(
    config,
    "V",
    asFetch(async () =>
      reply({
        status: "VALID",
        tran_id: "SSL-1",
        val_id: "V",
        amount: "2590.00",
        currency_type: "BDT",
      }),
    ),
  );
  assert.deepEqual(result, {
    status: "VALID",
    tranId: "SSL-1",
    valId: "V",
    amountPaisa: 259000,
    currency: "BDT",
  });

  const odd = await validatePayment(
    config,
    "V",
    asFetch(async () => reply({ status: "VALID", amount: "19.99", currency: "BDT" })),
  );
  assert.equal(odd.amountPaisa, 1999);
  assert.equal(odd.currency, "BDT");
  await assert.rejects(
    validatePayment(
      config,
      "V",
      asFetch(async () => reply({}, 503)),
    ),
    /HTTP 503/,
  );
});

test("one-time codes are 6 digits, repeatable, and differ per order, resend and server secret", () => {
  const code = deriveOtp("order-1", 1, "secret");
  assert.match(code, /^\d{6}$/);
  assert.equal(code, deriveOtp("order-1", 1, "secret"));
  assert.notEqual(code, deriveOtp("order-2", 1, "secret"));
  assert.notEqual(code, deriveOtp("order-1", 2, "secret"));
  assert.notEqual(code, deriveOtp("order-1", 1, "other"));
});

test("code comparison accepts only the exact code", () => {
  assert.equal(otpMatches("123456", "123456"), true);
  assert.equal(otpMatches("123456", " 123456 "), true);
  assert.equal(otpMatches("123456", "123457"), false);
  assert.equal(otpMatches("123456", "12345"), false);
  assert.equal(otpMatches("123456", ""), false);
  assert.equal(maskPhone("01712345678"), "••••••••678");
  assert.equal(isOtpRequired({}), false);
  assert.equal(isOtpRequired({ COD_REQUIRE_OTP: "true" }), true);
  assert.equal(isOtpRequired({ COD_REQUIRE_OTP: "yes" }), false);
});

test("courier booking is available only for a named, supported provider", async () => {
  assert.equal(getCourierProvider({}), null);
  assert.equal(getCourierProvider({ COURIER_PROVIDER: "pathao" }), null);
  assert.equal(getCourierProvider({ COURIER_PROVIDER: "mock" }), mockCourier);
  const a = await mockCourier.createShipment({} as never);
  const b = await mockCourier.createShipment({} as never);
  assert.notEqual(a.trackingCode, b.trackingCode);
  assert.match(a.trackingCode, /^MOCK-[0-9A-F]{8}$/);
});

test("the shipping email shows the courier and tracking code, escaped", () => {
  const data: OrderEmailData = {
    orderId: "o1",
    orderNumber: "NX-1",
    recipientName: "A",
    paymentMethod: "COD",
    items: [{ name: "Hub", quantity: 1, lineTotalTk: 100 }],
    subtotalTk: 100,
    deliveryFeeTk: 0,
    totalTk: 100,
    deliveryName: "Std",
    address: ["x"],
    tracking: { courier: "Demo courier", code: "<b>T1</b>" },
    siteUrl: "https://shop.example",
  };
  const { text, html } = renderOrderEmail("ORDER_SHIPPED", data);
  assert.match(text, /Courier: Demo courier · Tracking code: <b>T1<\/b>/);
  assert.ok(!html.includes("<b>T1</b>"));
  assert.ok(html.includes("&lt;b&gt;T1&lt;/b&gt;"));
  assert.ok(
    !renderOrderEmail("ORDER_SHIPPED", { ...data, tracking: undefined }).text.includes(
      "Tracking code",
    ),
  );
});
