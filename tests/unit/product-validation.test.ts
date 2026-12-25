import assert from "node:assert/strict";
import test from "node:test";

import {
  parseProductCreate,
  parseProductUpdate,
  slugify,
  stockAdjustmentSchema,
} from "../../src/lib/product-validation";

const valid = {
  name: "Arc USB-C Hub",
  slug: "",
  sku: "nx-hub-01",
  summary: "",
  description: "A compact seven-port USB-C hub.",
  priceTk: "4500",
  compareAtPriceTk: "",
  status: "ACTIVE",
  categoryId: "cat_1",
  stockQuantity: "12",
  isFeatured: "on",
};

test("a valid form is converted to typed values", () => {
  const result = parseProductCreate(valid);
  assert.ok(result.ok);
  assert.equal(result.data.sku, "NX-HUB-01");
  assert.equal(result.data.slug, "arc-usb-c-hub");
  assert.equal(result.data.priceTk, 4500);
  assert.equal(result.data.compareAtPriceTk, null);
  assert.equal(result.data.summary, null);
  assert.equal(result.data.stockQuantity, 12);
  assert.equal(result.data.isFeatured, true);
});

test("an unticked checkbox means not featured", () => {
  const withoutCheckbox: Record<string, string> = { ...valid };
  delete withoutCheckbox.isFeatured;
  const result = parseProductUpdate(withoutCheckbox);
  assert.ok(result.ok);
  assert.equal(result.data.isFeatured, false);
});

test("prices must be positive whole numbers", () => {
  for (const priceTk of ["0", "-5", "12.5", "abc", "", "99999999999"]) {
    const result = parseProductUpdate({ ...valid, priceTk });
    assert.equal(result.ok, false, `price "${priceTk}" must be rejected`);
    if (!result.ok) assert.ok(result.fieldErrors.priceTk);
  }
});

test("compare-at price must exceed the price", () => {
  const same = parseProductUpdate({ ...valid, compareAtPriceTk: "4500" });
  assert.equal(same.ok, false);
  const higher = parseProductUpdate({ ...valid, compareAtPriceTk: "5200" });
  assert.ok(higher.ok);
  assert.equal(higher.data.compareAtPriceTk, 5200);
});

test("slug and SKU formats are enforced", () => {
  assert.equal(parseProductUpdate({ ...valid, slug: "Bad Slug!" }).ok, false);
  assert.equal(parseProductUpdate({ ...valid, slug: "double--hyphen" }).ok, false);
  assert.equal(parseProductUpdate({ ...valid, sku: "x" }).ok, false);
  assert.equal(parseProductUpdate({ ...valid, sku: "has space" }).ok, false);
});

test("a name with no usable ASCII needs an explicit slug", () => {
  const blocked = parseProductUpdate({ ...valid, name: "চার্জার", slug: "" });
  assert.equal(blocked.ok, false);
  const explicit = parseProductUpdate({ ...valid, name: "চার্জার", slug: "charger" });
  assert.ok(explicit.ok);
});

test("unknown product statuses are rejected", () => {
  assert.equal(parseProductUpdate({ ...valid, status: "DELETED" }).ok, false);
});

test("creating a product requires an initial stock figure", () => {
  assert.equal(parseProductCreate({ ...valid, stockQuantity: "" }).ok, false);
  assert.equal(parseProductCreate({ ...valid, stockQuantity: "-1" }).ok, false);
});

test("slugify makes safe URL slugs", () => {
  assert.equal(slugify("  Fold Laptop Stand! "), "fold-laptop-stand");
  assert.equal(slugify("Café USB—C"), "cafe-usb-c");
  assert.equal(slugify("!!!"), "");
});

test("stock adjustments accept signed whole numbers with a reason", () => {
  const ok = stockAdjustmentSchema.safeParse({
    productId: "p",
    delta: "+10",
    reason: "Restock",
  });
  assert.ok(ok.success);
  assert.equal(ok.data.delta, 10);
  assert.equal(
    stockAdjustmentSchema.parse({ productId: "p", delta: "-3", reason: "Damaged" }).delta,
    -3,
  );
});

test("stock adjustments reject zero, decimals, huge values and missing reasons", () => {
  const bad = (delta: string, reason = "Valid reason") =>
    stockAdjustmentSchema.safeParse({ productId: "p", delta, reason }).success;
  assert.equal(bad("0"), false);
  assert.equal(bad("1.5"), false);
  assert.equal(bad("abc"), false);
  assert.equal(bad("1000000"), false);
  assert.equal(bad("5", ""), false);
});
