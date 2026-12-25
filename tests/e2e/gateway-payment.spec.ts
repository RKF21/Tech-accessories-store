import type { Server } from "node:http";

import { expect, test } from "@playwright/test";

import { checkoutAs, closeDb, db, removeE2eData } from "./helpers";
import { startFakeSslcommerz } from "./support/fake-sslcommerz";

// Needs the app started against the fake gateway, for example:
//   SSLCOMMERZ_STORE_ID=test SSLCOMMERZ_STORE_PASSWORD=test SSLCOMMERZ_BASE_URL=http://localhost:4010
// and E2E_GATEWAY_PORT=4010 for the tests. Without it these tests are skipped.
const port = Number(process.env.E2E_GATEWAY_PORT ?? 0);
test.skip(
  !port,
  "set E2E_GATEWAY_PORT (and start the app against the fake gateway) to run these",
);

let gateway: Server;
test.beforeAll(async () => {
  gateway = await startFakeSslcommerz(port);
});
test.afterAll(async () => {
  gateway?.close();
  await removeE2eData();
  await closeDb();
});

const order = async (number: string) =>
  (
    await db().query(
      `SELECT o.id, o.status, a.status AS attempt, a."providerRef", a.reference
         FROM store_order o JOIN payment_attempt a ON a."orderId" = o.id
        WHERE o."orderNumber" = $1 AND a.method = 'SSLCOMMERZ' ORDER BY a."createdAt" DESC`,
      [number],
    )
  ).rows;

async function startOnlineOrder(page: import("@playwright/test").Page, baseURL: string) {
  await checkoutAs(page, baseURL, /pay online/i, "Continue to payment");
  await page.waitForURL("**/checkout/payment/**");
  await expect(page.getByText(/Test mode/).first()).toBeVisible();
  const orderId = page.url().split("/payment/")[1].split("?")[0];
  const number = (
    await db().query(`SELECT "orderNumber" FROM store_order WHERE id = $1`, [orderId])
  ).rows[0].orderNumber as string;
  return { orderId, number };
}

test("a customer pays through the gateway and the order is confirmed exactly once", async ({
  page,
  baseURL,
}) => {
  const { number } = await startOnlineOrder(page, baseURL!);
  expect((await order(number))[0].status).toBe("PENDING_PAYMENT");

  await page.getByRole("button", { name: /^Pay ৳/ }).click();
  await page.waitForURL(`http://localhost:${port}/pay/**`);
  await page.getByRole("button", { name: "Pay now (test)" }).click();

  await page.waitForURL("**/checkout/success**");
  await expect(page.getByText("PAYMENT CONFIRMED")).toBeVisible();

  const [row] = await order(number);
  expect(row.status).toBe("CONFIRMED");
  expect(row.attempt).toBe("SUCCEEDED");
  expect(row.providerRef).toBe(`VAL-${row.reference}`);

  // The gateway notified us twice (server-to-server and browser): one email only.
  const emails = await db().query(
    `SELECT kind FROM email_outbox e JOIN store_order o ON o.id = e."orderId" WHERE o."orderNumber" = $1`,
    [number],
  );
  expect(emails.rows.map((r) => r.kind)).toEqual(["ORDER_CONFIRMED"]);
});

test("a failed or cancelled payment leaves the order unpaid and offers another try", async ({
  page,
  baseURL,
}) => {
  const { number } = await startOnlineOrder(page, baseURL!);

  await page.getByRole("button", { name: /^Pay ৳/ }).click();
  await page.waitForURL(`http://localhost:${port}/pay/**`);
  await page.getByRole("button", { name: "Fail payment" }).click();
  await page.waitForURL("**/checkout/payment/**gateway=fail**");
  await expect(page.getByText(/did not go through/)).toBeVisible();
  expect((await order(number))[0].status).toBe("PENDING_PAYMENT");

  await page.getByRole("button", { name: /^Pay ৳/ }).click();
  await page.waitForURL(`http://localhost:${port}/pay/**`);
  await page.getByRole("button", { name: "Cancel payment" }).click();
  await page.waitForURL("**/checkout/payment/**gateway=cancel**");
  await expect(page.getByText(/You cancelled the payment/)).toBeVisible();
  expect((await order(number))[0].status).toBe("PENDING_PAYMENT");

  // Third try succeeds: the earlier attempts do not get in the way.
  await page.getByRole("button", { name: /^Pay ৳/ }).click();
  await page.waitForURL(`http://localhost:${port}/pay/**`);
  await page.getByRole("button", { name: "Pay now (test)" }).click();
  await page.waitForURL("**/checkout/success**");
  expect((await order(number))[0].status).toBe("CONFIRMED");
});

test("a forged 'payment succeeded' message cannot confirm an order", async ({
  page,
  baseURL,
  request,
}) => {
  const { number } = await startOnlineOrder(page, baseURL!);
  const [row] = await order(number);

  const forged = await request.post(`${baseURL}/api/payments/sslcommerz/success`, {
    form: {
      tran_id: row.reference,
      val_id: "VAL-FORGED",
      status: "VALID",
      amount: "1.00",
    },
    maxRedirects: 0,
  });
  expect(forged.status()).toBe(303);
  expect(forged.headers().location).toContain("gateway=problem");

  const ipn = await request.post(`${baseURL}/api/payments/sslcommerz/ipn`, {
    form: { tran_id: row.reference, val_id: "VAL-FORGED", status: "VALID" },
  });
  expect(ipn.status()).toBe(200);

  expect((await order(number))[0].status).toBe("PENDING_PAYMENT");
  await page.goto(`/checkout/payment/${row.id}?gateway=problem`);
  await expect(page.getByText(/could not confirm your payment/)).toBeVisible();
});
