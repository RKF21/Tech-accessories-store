import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import {
  PASSWORD,
  closeDb,
  createVerifiedUser,
  removeE2eData,
  signInWithForm,
  totp,
} from "./helpers";

test.afterAll(async () => {
  await removeE2eData();
  await closeDb();
});

const nextWindow = (page: import("@playwright/test").Page) =>
  page.waitForTimeout(30_000 - (Date.now() % 30_000) + 1_500);

test("administrators must enrol in two-step verification, then use it to sign in", async ({
  page,
  baseURL,
}) => {
  const admin = await createVerifiedUser(page.context().request, baseURL!, {
    label: "2fa",
    admin: true,
  });

  // Signs in with a password alone, but the admin area stays closed.
  await signInWithForm(page, admin.email);
  await page.waitForURL("**/account");
  await page.goto("/admin");
  await page.waitForURL("**/account/security**");
  await expect(page.getByText(/must use two-step verification/)).toBeVisible();
  expect(await (await page.request.get("/admin/orders")).text()).not.toContain(
    "Search by order number",
  );

  // Enrol.
  await page.getByLabel("Confirm your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Set up two-step verification" }).click();
  await expect(page.getByAltText("QR code for your authenticator app")).toBeVisible();
  const secret = (await page.locator("code").first().innerText()).trim();
  const backupCodes = await page.locator("ul.grid li").allInnerTexts();
  expect(backupCodes.length).toBeGreaterThanOrEqual(8);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);

  await page.getByLabel("Authentication code").fill("000000");
  await page.getByRole("button", { name: "Turn on two-step verification" }).click();
  await expect(page.getByText(/That didn't work/).first()).toBeVisible();

  await page.getByLabel("Authentication code").fill(totp(secret));
  await page.getByRole("button", { name: "Turn on two-step verification" }).click();
  await expect(page.getByText("Two-step verification is now on.")).toBeVisible();

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  // Sign in again: the password is no longer enough.
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await signInWithForm(page, admin.email);
  await expect(page.getByRole("heading", { name: "Enter your code." })).toBeVisible();

  await page.getByLabel("Authentication code").fill("123456");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByText(/That code didn't work/)).toBeVisible();

  await nextWindow(page); // the enrolment code cannot be reused
  await page.getByLabel("Authentication code").fill(totp(secret));
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForURL("**/account");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  // A backup code works exactly once.
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await signInWithForm(page, admin.email);
  await page.getByRole("button", { name: "Use a backup code instead" }).click();
  await page.getByLabel("Backup code").fill(backupCodes[0].trim());
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForURL("**/account");

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await signInWithForm(page, admin.email);
  await page.getByRole("button", { name: "Use a backup code instead" }).click();
  await page.getByLabel("Backup code").fill(backupCodes[0].trim());
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByText(/That code didn't work/)).toBeVisible();
});
