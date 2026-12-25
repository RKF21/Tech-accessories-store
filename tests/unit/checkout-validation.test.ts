import assert from "node:assert/strict";
import test from "node:test";
import {
  checkoutSchema,
  deliveryAddressSchema,
  paymentSimulationSchema,
} from "../../src/lib/checkout-validation";
import { createCheckoutFingerprint } from "../../src/lib/checkout-fingerprint";

const validCheckout = {
  recipientName: "Test Customer",
  phone: "01712345678",
  addressLine1: "House 12, Road 4",
  addressLine2: "",
  area: "Dhanmondi",
  city: "Dhaka",
  postalCode: "1209",
  savedAddressId: "",
  deliveryOptionId: "demo-delivery-id",
  paymentMethod: "COD",
  checkoutKey: "550e8400-e29b-41d4-a716-446655440000",
};

test("checkout accepts Bangladesh local and international mobile formats", () => {
  assert.equal(checkoutSchema.safeParse(validCheckout).success, true);
  assert.equal(
    checkoutSchema.safeParse({ ...validCheckout, phone: "+8801712345678" }).success,
    true,
  );
});

test("checkout rejects invalid mobile numbers and malformed idempotency keys", () => {
  assert.equal(
    checkoutSchema.safeParse({ ...validCheckout, phone: "01112345678" }).success,
    false,
  );
  assert.equal(
    checkoutSchema.safeParse({ ...validCheckout, checkoutKey: "not-a-uuid" }).success,
    false,
  );
});

test("payment simulation accepts only known outcomes and UUID request keys", () => {
  const request = {
    orderId: "order_test_123",
    outcome: "success",
    requestKey: "550e8400-e29b-41d4-a716-446655440000",
  };
  assert.equal(paymentSimulationSchema.safeParse(request).success, true);
  assert.equal(
    paymentSimulationSchema.safeParse({ ...request, outcome: "refund" }).success,
    false,
  );
  assert.equal(
    paymentSimulationSchema.safeParse({ ...request, requestKey: "bad" }).success,
    false,
  );
});

test("saved delivery addresses require a valid Bangladesh phone and complete address", () => {
  const address = {
    recipientName: "Test Customer",
    phone: "01712345678",
    addressLine1: "House 12, Road 4",
    addressLine2: "",
    area: "Dhanmondi",
    city: "Dhaka",
    postalCode: "1209",
  };

  assert.equal(deliveryAddressSchema.safeParse(address).success, true);
  assert.equal(
    deliveryAddressSchema.safeParse({ ...address, phone: "01112345678" }).success,
    false,
  );
  assert.equal(
    deliveryAddressSchema.safeParse({ ...address, addressLine1: "Hi" }).success,
    false,
  );
});

test("checkout fingerprint stays stable for the same attempt details", () => {
  const parsed = checkoutSchema.parse(validCheckout);
  assert.equal(createCheckoutFingerprint(parsed), createCheckoutFingerprint(parsed));
});

test("checkout fingerprint changes when delivery details or option change", () => {
  const parsed = checkoutSchema.parse(validCheckout);
  const changedAddress = checkoutSchema.parse({
    ...validCheckout,
    addressLine1: "House 99, Road 10",
  });
  const changedDelivery = checkoutSchema.parse({
    ...validCheckout,
    deliveryOptionId: "another-delivery-option",
  });

  assert.notEqual(
    createCheckoutFingerprint(parsed),
    createCheckoutFingerprint(changedAddress),
  );
  assert.notEqual(
    createCheckoutFingerprint(parsed),
    createCheckoutFingerprint(changedDelivery),
  );
});

test("checkout fingerprint changes when the payment method changes", () => {
  const cod = checkoutSchema.parse(validCheckout);
  const online = checkoutSchema.parse({
    ...validCheckout,
    paymentMethod: "SIMULATED_ONLINE",
  });
  assert.notEqual(createCheckoutFingerprint(cod), createCheckoutFingerprint(online));
});

test("checkout rejects unknown payment methods", () => {
  assert.equal(
    checkoutSchema.safeParse({ ...validCheckout, paymentMethod: "BITCOIN" }).success,
    false,
  );
});
