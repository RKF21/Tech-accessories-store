import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  "/",
  "/products",
  "/cart",
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/shipping",
  "/returns",
  "/privacy",
  "/terms",
  "/contact",
  "/this-page-does-not-exist",
];
const VIEWPORTS = [
  { name: "phone", width: 360, height: 800 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 900 },
];

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.name} (${viewport.width}px)`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    for (const path of PAGES) {
      test(`${path}: no WCAG A/AA violations, no sideways scroll, no console errors`, async ({
        page,
      }) => {
        const errors: string[] = [];
        page.on(
          "console",
          (message) => message.type() === "error" && errors.push(message.text()),
        );
        page.on("pageerror", (error) => errors.push(error.message));

        await page.goto(path, { waitUntil: "networkidle" });

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow, "page is wider than the screen").toBeLessThanOrEqual(0);

        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(
          results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`),
        ).toEqual([]);
        // A missing page returns 404 resources by design; everything else must be clean.
        if (path !== "/this-page-does-not-exist") expect(errors).toEqual([]);
      });
    }

    test("a product page", async ({ page }) => {
      await page.goto("/products", { waitUntil: "networkidle" });
      await page.locator('a[href^="/products/"]').first().click();
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });
  });
}

test("keyboard users can reach the main content with the skip link", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
});

test("unknown addresses are a real 404 (not a soft 404)", async ({ request }) => {
  expect((await request.get("/not-a-real-page")).status()).toBe(404);
});

test("security headers are present on pages", async ({ request }) => {
  const response = await request.get("/");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBeTruthy();
  expect(headers["x-powered-by"]).toBeUndefined();
});
