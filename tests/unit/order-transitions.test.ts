import assert from "node:assert/strict";
import test from "node:test";

import { canTransition, nextFulfillmentStatuses } from "../../src/lib/order-transitions";

test("a normal order moves forward one step at a time", () => {
  assert.ok(canTransition("UNFULFILLED", "PROCESSING"));
  assert.ok(canTransition("PROCESSING", "SHIPPED"));
  assert.ok(canTransition("SHIPPED", "DELIVERED"));
});

test("steps cannot be skipped or reversed", () => {
  assert.equal(canTransition("UNFULFILLED", "SHIPPED"), false);
  assert.equal(canTransition("UNFULFILLED", "DELIVERED"), false);
  assert.equal(canTransition("SHIPPED", "PROCESSING"), false);
  assert.equal(canTransition("DELIVERED", "SHIPPED"), false);
});

test("an order can be cancelled only until it ships", () => {
  assert.ok(canTransition("UNFULFILLED", "CANCELLED"));
  assert.ok(canTransition("PROCESSING", "CANCELLED"));
  assert.equal(canTransition("SHIPPED", "CANCELLED"), false);
  assert.equal(canTransition("DELIVERED", "CANCELLED"), false);
});

test("a failed delivery can be retried or returned", () => {
  assert.deepEqual([...nextFulfillmentStatuses("DELIVERY_FAILED")].sort(), [
    "RETURNED",
    "SHIPPED",
  ]);
});

test("delivered, returned and cancelled are final", () => {
  for (const status of ["DELIVERED", "RETURNED", "CANCELLED"] as const) {
    assert.deepEqual(nextFulfillmentStatuses(status), []);
  }
});
