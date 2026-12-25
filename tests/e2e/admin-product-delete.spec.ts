import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { adminContext, closeDb, db, removeE2eData } from "./helpers";

test.afterAll(async () => {
  await db().query(`DELETE FROM "Product" WHERE sku LIKE 'E2E-DEL-%'`);
  await removeE2eData();
  await closeDb();
});

async function insertProduct(status: "ACTIVE" | "ARCHIVED", sku: string) {
  const category = await db().query(`SELECT id FROM "Category" LIMIT 1`);
  const id = `e2e_${sku.toLowerCase()}_${Date.now()}`;
  await db().query(
    `INSERT INTO "Product" (id, name, slug, sku, description, "priceTk", "stockQuantity", status, "categoryId", "updatedAt")
     VALUES ($1, $2, $1, $3, 'E2E product for the delete test', 1500, 4, $4::"ProductStatus", $5, now())`,
    [id, `E2E Delete ${sku}`, sku, status, category.rows[0].id],
  );
  return id;
}

const exists = async (id: string) =>
  (await db().query(`SELECT 1 FROM "Product" WHERE id = $1`, [id])).rowCount === 1;

test("deleting a product needs archiving first, then an explicit confirmation", async ({
  browser,
  baseURL,
}) => {
  const { context, email } = await adminContext(() => browser.newContext(), baseURL!);
  const page = await context.newPage();

  // A live product cannot be deleted: only the instruction to archive it is shown.
  const live = await insertProduct("ACTIVE", "E2E-DEL-LIVE");
  await page.goto(`/admin/products/${live}`);
  await expect(page.getByText(/first set its status to Archived/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Delete permanently/ })).toHaveCount(0);

  // An archived product shows the button and, after a click, a warning dialog.
  const archived = await insertProduct("ARCHIVED", "E2E-DEL-ARCH");
  // A customer cart that holds this product, so the dialog and the audit entry have something to report.
  await db().query(
    `INSERT INTO cart (id, "userId", "updatedAt")
     SELECT 'e2e_cart_' || id, id, now() FROM "user" WHERE email = $1
     ON CONFLICT DO NOTHING`,
    [email],
  );
  await db().query(
    `INSERT INTO cart_item (id, "cartId", "productId", quantity, "updatedAt")
     SELECT 'e2e_ci_' || $1, c.id, $1, 1, now() FROM cart c JOIN "user" u ON u.id = c."userId" WHERE u.email = $2`,
    [archived, email],
  );
  await page.goto(`/admin/products/${archived}`);
  await page.getByRole("button", { name: /Delete permanently/ }).click();

  const dialog = page.getByRole("dialog", { name: /Delete .* permanently\?/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("This cannot be undone.")).toBeVisible();
  await expect(
    dialog.getByText(/No order has ever contained this product/),
  ).toBeVisible();
  await expect(dialog.getByText(/Its stock record \(4 units\)/)).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);

  // Cancel: nothing is deleted and the dialog closes.
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(await exists(archived)).toBe(true);

  // Escape also closes it without deleting.
  await page.getByRole("button", { name: /Delete permanently/ }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(await exists(archived)).toBe(true);

  // Confirm: the product is gone, an audit entry exists, and the list says so.
  await page.getByRole("button", { name: /Delete permanently/ }).click();
  await dialog.getByRole("button", { name: "Yes, delete permanently" }).click();
  await page.waitForURL("**/admin/products?deleted=1");
  await expect(page.getByText(/permanently deleted/)).toBeVisible();
  expect(await exists(archived)).toBe(false);
  const audit = await db().query(
    `SELECT details FROM audit_log WHERE "entityId" = $1 AND action = 'product.delete'`,
    [archived],
  );
  expect(audit.rowCount).toBe(1);
  expect(audit.rows[0].details.carts).toBe(1);

  // The deleted product's address is now a not-found page.
  await page.goto(`/admin/products/${archived}`);
  await expect(page.getByText("Page not found")).toBeVisible();
  await context.close();
});
