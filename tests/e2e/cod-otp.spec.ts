import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { checkoutAs, closeDb, db, removeE2eData } from "./helpers";

// Needs the app started with COD_REQUIRE_OTP=true and SMS_PROVIDER=demo (the
// code is then shown on screen) and E2E_COD_OTP=1 for the tests.
test.skip(
  !process.env.E2E_COD_OTP,
  "set E2E_COD_OTP=1 and start the app with COD_REQUIRE_OTP=true SMS_PROVIDER=demo",
);

test.afterAll(async () => {
  await removeE2eData();
  await closeDb();
});

const demoCode = async (page: import("@playwright/test").Page) => {
  const text = await page
    .locator("p")
    .filter({ hasText: /Demo mode/ })
    .innerText();
  return text.match(/(\d{6})\s*$/)![1];
};

test("a cash-on-delivery order is confirmed only after the customer enters the code", async ({
  page,
  baseURL,
}) => {
  await checkoutAs(page, baseURL!, /cash on delivery/i, "Place order");
  await page.waitForURL("**/checkout/payment/**");
  await expect(
    page.getByRole("heading", { name: "Enter the code we sent you" }),
  ).toBeVisible();
  await expect(page.getByText(/••••••••678/)).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);

  const orderId = page.url().split("/payment/")[1].split("?")[0];
  const status = async () =>
    (await db().query(`SELECT status FROM store_order WHERE id = $1`, [orderId])).rows[0]
      .status;
  expect(await status()).toBe("PENDING_PAYMENT");
  const emails = () =>
    db().query(`SELECT 1 FROM email_outbox WHERE "orderId" = $1`, [orderId]);
  expect((await emails()).rowCount).toBe(0);

  const code = await demoCode(page);
  const wrong = code === "000000" ? "111111" : "000000";
  await page.getByLabel("Confirmation code").fill(wrong);
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(
    page.getByText(/That code is not right. 4 attempt\(s\) left/),
  ).toBeVisible();
  expect(await status()).toBe("PENDING_PAYMENT");

  // Asking for a new code straight away is refused (cooldown).
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByText(/wait a few seconds/)).toBeVisible();

  await page.getByLabel("Confirmation code").fill(code);
  await page.getByRole("button", { name: "Confirm order" }).click();
  await page.waitForURL("**/checkout/success**");
  await expect(page.getByText(/ORDER PLACED · PAY ON DELIVERY/)).toBeVisible();
  expect(await status()).toBe("CONFIRMED");
  expect((await emails()).rowCount).toBe(1);
});

test("guessing wrong codes locks the order's code", async ({ page, baseURL }) => {
  await checkoutAs(page, baseURL!, /cash on delivery/i, "Place order");
  await page.waitForURL("**/checkout/payment/**");
  const code = await demoCode(page);
  const wrong = code === "000000" ? "111111" : "000000";

  for (let i = 0; i < 5; i++) {
    await page.getByLabel("Confirmation code").fill(wrong);
    await page.getByRole("button", { name: "Confirm order" }).click();
    await expect(
      page.getByText(i < 4 ? /That code is not right/ : /Too many wrong codes/),
    ).toBeVisible();
  }
  await page.reload();
  await expect(page.getByLabel("Confirmation code")).toBeDisabled();
});
