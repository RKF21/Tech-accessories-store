import assert from "node:assert/strict";
import test from "node:test";

import {
  getEnabledPaymentMethods,
  isPaymentMethodEnabled,
} from "../../src/lib/payment-config";

test("with no configuration only cash on delivery is available", () => {
  assert.deepEqual(getEnabledPaymentMethods({}), ["COD"]);
});

test("the simulator is enabled only by an exact opt-in value", () => {
  for (const value of ["TRUE", "1", "yes", "", undefined]) {
    assert.equal(
      isPaymentMethodEnabled("SIMULATED_ONLINE", { ENABLE_SIMULATED_PAYMENT: value }),
      false,
      `value ${String(value)} must not enable the simulator`,
    );
  }
  assert.equal(
    isPaymentMethodEnabled("SIMULATED_ONLINE", { ENABLE_SIMULATED_PAYMENT: "true" }),
    true,
  );
});

test("cash on delivery can be switched off explicitly", () => {
  assert.deepEqual(getEnabledPaymentMethods({ ENABLE_COD: "false" }), []);
  assert.deepEqual(
    getEnabledPaymentMethods({ ENABLE_COD: "false", ENABLE_SIMULATED_PAYMENT: "true" }),
    ["SIMULATED_ONLINE"],
  );
});
