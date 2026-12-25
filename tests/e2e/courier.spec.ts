import { expect, test } from "@playwright/test";

import { adminContext, checkoutAs, closeDb, db, removeE2eData } from "./helpers";

// Needs the app started with COURIER_PROVIDER=mock (and OTP switched off) and
// E2E_COURIER=1 for the tests.
test.skip(
  !process.env.E2E_COURIER,
  "set E2E_COURIER=1 and start the app with COURIER_PROVIDER=mock",
);

test.afterAll(async () => {
  await removeE2eData();
  await closeDb();
});

test("an admin books a demo courier and the customer sees the tracking code", async ({
  page,
  browser,
  baseURL,
}) => {
  await checkoutAs(page, baseURL!, /cash on delivery/i, "Place order");
  await page.waitForURL("**/checkout/success**");
  const number = new URL(page.url()).searchParams.get("order")!;

  const { context } = await adminContext(() => browser.newContext(), baseURL!);
  const admin = await context.newPage();
  await admin.goto("/admin/orders");
  await admin.getByRole("link", { name: number }).click();

  // Not yet being processed: the courier card explains what to do first.
  await expect(admin.getByText(/Start processing the order first/)).toBeVisible();
  await admin.getByRole("button", { name: "Start processing" }).click();
  await expect(admin.getByText("Order updated.")).toBeVisible();

  await admin.reload();
  await admin.getByRole("button", { name: "Book Demo courier" }).click();
  await expect(admin.getByText(/Courier booked. Tracking code MOCK-/)).toBeVisible();
  const code = (await admin.getByText(/Tracking code:/).innerText()).match(
    /MOCK-[0-9A-F]{8}/,
  )![0];

  // Cancelling the order is refused while a courier is booked.
  admin.on("dialog", (dialog) => dialog.accept());
  await admin.getByLabel(/Note/).fill("Customer asked to cancel");
  await admin.getByRole("button", { name: "Cancel order" }).click();
  await expect(admin.getByText(/Cancel the courier booking first/)).toBeVisible();

  // The customer sees the courier and tracking code on their order page.
  await page.goto("/account/orders");
  await page
    .getByRole("link", { name: new RegExp(number) })
    .first()
    .click();
  await expect(page.getByText(code)).toBeVisible();

  // Shipping afterwards works.
  await admin.getByRole("button", { name: "Mark as shipped" }).click();
  await expect(admin.getByText("Order updated.")).toBeVisible();
  const shipment = await db().query(
    `SELECT s."trackingCode" FROM shipment s JOIN store_order o ON o.id = s."orderId" WHERE o."orderNumber" = $1`,
    [number],
  );
  expect(shipment.rows[0].trackingCode).toBe(code);
  await context.close();
});
