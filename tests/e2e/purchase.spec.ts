import { expect, test } from "@playwright/test";

import {
  adminContext,
  closeDb,
  createVerifiedUser,
  db,
  removeE2eData,
  signInWithForm,
} from "./helpers";

test.afterAll(async () => {
  await removeE2eData();
  await closeDb();
});

test("a guest shops, signs in, pays on delivery, and an admin fulfils the order", async ({
  page,
  browser,
  baseURL,
}) => {
  const url = baseURL!;

  // 1. A guest adds a product; the header count updates at once.
  await page.goto("/products");
  await page
    .getByRole("button", { name: /add to cart/i })
    .first()
    .click();
  await expect(page.getByRole("link", { name: /Cart, 1 items/ })).toBeVisible();

  // 2. Signing in merges the guest cart into the account cart.
  const customer = await createVerifiedUser(page.context().request, url, {
    label: "buyer",
  });
  await signInWithForm(page, customer.email);
  await page.waitForURL("**/account");
  await page.goto("/cart");
  await expect(page.getByRole("link", { name: /Cart, 1 items/ })).toBeVisible();

  // 3. Checkout with cash on delivery.
  await page.goto("/checkout");
  await page.getByLabel(/recipient/i).fill("E2E Buyer");
  await page.getByLabel("Bangladesh mobile number").fill("01712345678");
  await page.getByLabel("Address", { exact: true }).fill("House 12, Road 4");
  await page.getByLabel("Area / thana").fill("Dhanmondi");
  await page.getByLabel("City / district").fill("Dhaka");
  await page.getByRole("radio", { name: /cash on delivery/i }).check();
  await page.getByRole("button", { name: "Place order" }).click();

  await page.waitForURL("**/checkout/success**");
  await expect(page.getByText(/ORDER PLACED/)).toBeVisible();
  const orderNumber = new URL(page.url()).searchParams.get("order")!;
  expect(orderNumber).toMatch(/^NX-/);

  // 4. The cart is empty everywhere straight after the order (regression: stale cart).
  await expect(page.getByRole("link", { name: /Cart, 0 items/ })).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByText("Your cart is empty")).toBeVisible();

  // 5. The order appears in the customer's history.
  await page.goto("/account/orders");
  await expect(page.getByText(orderNumber)).toBeVisible();

  // 6. A confirmation email was queued with the order, exactly once.
  const emails = await db().query(
    `SELECT e.kind FROM email_outbox e JOIN store_order o ON o.id = e."orderId" WHERE o."orderNumber" = $1`,
    [orderNumber],
  );
  expect(emails.rows.map((row) => row.kind)).toEqual(["ORDER_CONFIRMED"]);

  // 7. An administrator (with two-factor on) moves the order forward.
  const { context: adminCtx } = await adminContext(() => browser.newContext(), url);
  const admin = await adminCtx.newPage();
  await admin.goto("/admin/orders");
  await admin.getByRole("link", { name: orderNumber }).click();
  await admin.getByRole("button", { name: "Start processing" }).click();
  await expect(admin.getByText("Order updated.")).toBeVisible();
  await admin.getByRole("button", { name: "Mark as shipped" }).click();
  await expect(admin.getByText("Order updated.")).toBeVisible();

  // 8. The customer sees the new status, and a shipping email was queued.
  await page.goto("/account/orders");
  await page
    .getByRole("link", { name: new RegExp(orderNumber) })
    .first()
    .click();
  await expect(page.getByText(/Fulfilment: SHIPPED/i)).toBeVisible();
  const afterShip = await db().query(
    `SELECT e.kind FROM email_outbox e JOIN store_order o ON o.id = e."orderId" WHERE o."orderNumber" = $1 ORDER BY e.kind`,
    [orderNumber],
  );
  expect(afterShip.rows.map((row) => row.kind)).toEqual([
    "ORDER_CONFIRMED",
    "ORDER_SHIPPED",
  ]);
  await adminCtx.close();
});

test("a signed-out visitor is sent to sign in and returns afterwards", async ({
  page,
}) => {
  await page.goto("/checkout");
  await page.waitForURL("**/sign-in**");
  expect(new URL(page.url()).searchParams.get("next")).toBe("/checkout");
});

test("a customer cannot open the admin area", async ({ page, baseURL }) => {
  const customer = await createVerifiedUser(page.context().request, baseURL!, {
    label: "plain",
  });
  await signInWithForm(page, customer.email);
  await page.waitForURL("**/account");
  await page.goto("/admin");
  await expect(page.getByText("Page not found")).toBeVisible();
  await expect(page.getByText("Awaiting processing")).toHaveCount(0);
});
