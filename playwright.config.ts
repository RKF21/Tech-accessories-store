import { config as loadEnv } from "dotenv";
import { defineConfig, devices } from "@playwright/test";

loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

/**
 * Browser tests run against a production build:
 *   pnpm build && pnpm test:e2e
 * They create their own users (prefix "e2e-") in the configured database, so
 * use a development database. Install the browser once with:
 *   pnpm exec playwright install chromium
 */
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    launchOptions: {
      // Lets CI or a sandbox supply its own Chromium binary.
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
      args: process.env.PLAYWRIGHT_CHROMIUM_ARGS?.split(" ").filter(Boolean),
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm start",
    url: `${baseURL}/api/health`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
