import { createHmac, randomUUID } from "node:crypto";

import {
  expect,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { Pool } from "pg";

export const PASSWORD = "E2e-Passw0rd-Strong!";

let pool: Pool | null = null;
export const db = () =>
  (pool ??= new Pool({ connectionString: process.env.DATABASE_URL }));
export const closeDb = async () => {
  await pool?.end();
  pool = null;
};

export const uniqueEmail = (label: string) =>
  `e2e-${label}-${randomUUID().slice(0, 8)}@example.test`;

function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...input.replace(/=+$/, "").toUpperCase()]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, "0"))
    .join("");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
}

/** RFC 6238 time-based one-time password (what an authenticator app computes). */
export function totp(secret: string): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(value).padStart(6, "0");
}

const authHeaders = (baseURL: string) => ({
  Origin: baseURL,
  "Content-Type": "application/json",
});

/** Creates an account through the real sign-up endpoint and marks its email verified. */
export async function createVerifiedUser(
  request: APIRequestContext,
  baseURL: string,
  options: { label: string; admin?: boolean },
) {
  const email = uniqueEmail(options.label);
  const signUp = await request.post(`${baseURL}/api/auth/sign-up/email`, {
    headers: authHeaders(baseURL),
    data: { name: `E2E ${options.label}`, email, password: PASSWORD },
  });
  expect(signUp.ok(), "sign-up should succeed").toBeTruthy();
  await db().query(
    `UPDATE "user" SET "emailVerified" = true, role = $2 WHERE email = $1`,
    [email, options.admin ? "ADMIN" : "CUSTOMER"],
  );
  return { email, password: PASSWORD };
}

/**
 * A signed-in administrator context. Two-step verification is switched on in the
 * database rather than enrolled through the API: the admin-two-factor spec covers
 * real enrolment, and skipping the one-time-code endpoint keeps these tests clear
 * of its per-IP rate limit.
 */
export async function adminContext(
  newContext: () => Promise<BrowserContext>,
  baseURL: string,
): Promise<{ context: BrowserContext; email: string }> {
  const context = await newContext();
  const { email } = await createVerifiedUser(context.request, baseURL, {
    label: "admin",
    admin: true,
  });

  const signIn = await context.request.post(`${baseURL}/api/auth/sign-in/email`, {
    headers: authHeaders(baseURL),
    data: { email, password: PASSWORD },
  });
  expect(signIn.ok()).toBeTruthy();
  await db().query(`UPDATE "user" SET "twoFactorEnabled" = true WHERE email = $1`, [
    email,
  ]);
  return { context, email };
}

export async function signInWithForm(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function removeE2eData() {
  const users = await db().query(
    `SELECT id FROM "user" WHERE email LIKE 'e2e-%@example.test'`,
  );
  const ids = users.rows.map((row) => row.id as string);
  if (ids.length === 0) return;
  await db().query(`DELETE FROM store_order WHERE "userId" = ANY($1)`, [ids]);
  await db().query(`DELETE FROM audit_log WHERE "actorId" = ANY($1)`, [ids]);
  await db().query(`DELETE FROM "user" WHERE id = ANY($1)`, [ids]);
}

/**
 * A signed-in customer with one product in the cart, taken through the checkout
 * form with the chosen payment method; returns after the order button is pressed.
 */
export async function checkoutAs(
  page: Page,
  baseURL: string,
  paymentLabel: RegExp,
  buttonName: string,
) {
  const customer = await createVerifiedUser(page.context().request, baseURL, {
    label: "buyer",
  });
  await signInWithForm(page, customer.email);
  await page.waitForURL("**/account");
  await page.goto("/products");
  await page
    .getByRole("button", { name: /add to cart/i })
    .first()
    .click();
  await expect(page.getByRole("link", { name: /Cart, 1 items/ })).toBeVisible();

  await page.goto("/checkout");
  await page.getByLabel(/recipient/i).fill("E2E Buyer");
  await page.getByLabel("Bangladesh mobile number").fill("01712345678");
  await page.getByLabel("Address", { exact: true }).fill("House 12, Road 4");
  await page.getByLabel("Area / thana").fill("Dhanmondi");
  await page.getByLabel("City / district").fill("Dhaka");
  await page.getByRole("radio", { name: paymentLabel }).check();
  await page.getByRole("button", { name: buttonName }).click();
  return customer;
}
