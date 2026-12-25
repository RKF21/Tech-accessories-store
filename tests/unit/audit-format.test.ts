import assert from "node:assert/strict";
import test from "node:test";

import { describeAudit } from "../../src/lib/audit-format";

test("product changes list each changed field", () => {
  const text = describeAudit("product.update", {
    changes: {
      priceTk: { from: 1000, to: 1200 },
      status: { from: "DRAFT", to: "ACTIVE" },
    },
  });
  assert.equal(text, "Changed priceTk: 1000 → 1200; status: DRAFT → ACTIVE");
});

test("long descriptions are summarised, not dumped", () => {
  const text = describeAudit("product.update", {
    changes: { description: { from: "a", to: "b" } },
  });
  assert.equal(text, "Changed description edited");
});

test("stock adjustments show direction, result and reason", () => {
  assert.equal(
    describeAudit("product.stock_adjust", {
      delta: -2,
      from: 7,
      to: 5,
      reason: "Damaged",
    }),
    "Stock -2 (7 → 5) · Damaged",
  );
  assert.match(
    describeAudit("product.stock_adjust", {
      delta: 10,
      from: 0,
      to: 10,
      reason: "Restock",
    }),
    /^Stock \+10/,
  );
});

test("a refund requirement is impossible to miss", () => {
  const text = describeAudit("order.fulfillment", {
    from: "PROCESSING",
    to: "CANCELLED",
    note: "Supplier issue",
    refundRequired: true,
  });
  assert.match(text, /REFUND NEEDED/);
});

test("unknown or malformed entries never throw", () => {
  assert.equal(describeAudit("something.else", null), "something.else");
  assert.equal(describeAudit("product.update", "garbage"), "Saved the product");
});

test("a product deletion is described with what it affected", () => {
  const text = describeAudit("product.delete", {
    name: "Old hub",
    sku: "NX-OLD-1",
    orders: 2,
    carts: 1,
    images: 3,
  });
  assert.equal(
    text,
    "Permanently deleted Old hub (NX-OLD-1) · 2 order(s), 1 cart(s), 3 image(s) affected",
  );
});

test("category audit actions are described", () => {
  assert.equal(
    describeAudit("category.create", { name: "Desk accessories" }),
    "Created the category Desk accessories",
  );
  assert.equal(
    describeAudit("category.archive", { name: "Desk accessories" }),
    "Archived the category Desk accessories",
  );
  assert.equal(
    describeAudit("category.update", {
      changes: { description: { from: "Old", to: "New" } },
    }),
    "Changed description edited",
  );
});
