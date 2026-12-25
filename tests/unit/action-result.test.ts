import assert from "node:assert/strict";
import test from "node:test";

import { toActionResult, UserFacingError } from "../../src/lib/action-result";

test("expected failures become result values instead of exceptions", async () => {
  const result = await toActionResult(async () => {
    throw new UserFacingError("Your cart is empty.");
  });
  assert.deepEqual(result, { ok: false, message: "Your cart is empty." });
});

test("successful operations are wrapped as ok results", async () => {
  assert.deepEqual(await toActionResult(async () => 42), { ok: true, data: 42 });
});

test("unexpected errors are never converted, so they reach the error boundary", async () => {
  await assert.rejects(
    toActionResult(async () => {
      throw new Error("database exploded");
    }),
    /database exploded/,
  );
});
