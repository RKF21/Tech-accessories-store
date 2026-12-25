import assert from "node:assert/strict";
import test from "node:test";

import { isDueForRetry } from "../../src/lib/email-outbox-schedule";
import { renderOrderEmail, type OrderEmailData } from "../../src/lib/email-templates";

const data: OrderEmailData = {
  orderId: "ord_1",
  orderNumber: "NX-ABC-123",
  recipientName: "Rubayet",
  paymentMethod: "COD",
  items: [{ name: "Arc USB-C Hub", quantity: 2, lineTotalTk: 9000 }],
  subtotalTk: 9000,
  deliveryFeeTk: 60,
  totalTk: 9060,
  deliveryName: "Standard",
  address: ["Rubayet", "01712345678", "House 12, Road 4", "Dhanmondi, Dhaka, 1209"],
  siteUrl: "https://shop.example",
};

test("customer-supplied text can never inject HTML", () => {
  const { html } = renderOrderEmail("ORDER_CONFIRMED", {
    ...data,
    recipientName: '<script>alert("x")</script>',
    items: [{ name: "<img src=x onerror=alert(1)>", quantity: 1, lineTotalTk: 1 }],
    address: ["<b>bold</b>"],
  });
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(!html.includes("<b>bold</b>"));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("a name containing a line break cannot break the subject header", () => {
  const { subject } = renderOrderEmail("ORDER_SHIPPED", {
    ...data,
    orderNumber: "NX-1\r\nBcc: x@evil.test",
  });
  assert.ok(!/[\r\n]/.test(subject));
});

test("cash on delivery and online orders get different, accurate wording", () => {
  assert.match(renderOrderEmail("ORDER_CONFIRMED", data).text, /pay in cash/i);
  assert.match(
    renderOrderEmail("ORDER_CONFIRMED", { ...data, paymentMethod: "SIMULATED_ONLINE" })
      .text,
    /payment was received/i,
  );
});

test("each email links to the customer's own order page", () => {
  for (const kind of [
    "ORDER_CONFIRMED",
    "ORDER_SHIPPED",
    "ORDER_DELIVERED",
    "ORDER_CANCELLED",
  ] as const) {
    const { text, html } = renderOrderEmail(kind, data);
    assert.ok(text.includes("https://shop.example/account/orders/ord_1"));
    assert.ok(html.includes("https://shop.example/account/orders/ord_1"));
  }
});

test("emails contain the totals and make no promise the store hasn't made", () => {
  const { text } = renderOrderEmail("ORDER_CANCELLED", data);
  assert.match(text, /Total: ৳9,060/);
  assert.ok(!/refund within|will be refunded|guarantee/i.test(text));
});

test("retries back off: immediate, then 2, 4, 8, 16 minutes", () => {
  const last = new Date("2026-11-12T10:00:00Z");
  const at = (minutes: number) => new Date(last.getTime() + minutes * 60_000);
  assert.equal(isDueForRetry(0, last, last), true);
  assert.equal(isDueForRetry(1, last, at(1)), false);
  assert.equal(isDueForRetry(1, last, at(2)), true);
  assert.equal(isDueForRetry(3, last, at(7)), false);
  assert.equal(isDueForRetry(3, last, at(8)), true);
});
