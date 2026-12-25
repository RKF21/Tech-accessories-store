import assert from "node:assert/strict";
import test from "node:test";

import { getIntegrationStatus } from "../../src/lib/integrations";

// The policy flag is passed in explicitly, so these tests do not depend on the
// real content file.
const status = (
  env: Record<string, string | undefined>,
  name: string,
  reviewed = false,
) => getIntegrationStatus(env, reviewed).find((item) => item.name === name);

test("everything optional is reported off when nothing is configured", () => {
  const items = getIntegrationStatus({}, true);
  assert.ok(items.length >= 8);
  assert.deepEqual([...new Set(items.map((item) => item.state))], ["off", "on"]);
  assert.equal(
    items.filter((item) => item.state === "on").length,
    1,
    "only the reviewed policies",
  );
});

test("a feature needing two variables is on only when both are set", () => {
  assert.equal(status({ RESEND_API_KEY: "x" }, "Order & account emails")?.state, "off");
  assert.equal(
    status({ RESEND_API_KEY: "x", EMAIL_FROM: "a@b.c" }, "Order & account emails")?.state,
    "on",
  );
});

test("policies show a warning until the owner marks them reviewed", () => {
  assert.equal(status({}, "Policy pages", false)?.state, "warn");
  assert.equal(status({}, "Policy pages", true)?.state, "on");
});

test("the payment simulator is flagged as dangerous in production", () => {
  assert.equal(
    status(
      { ENABLE_SIMULATED_PAYMENT: "true", NODE_ENV: "production" },
      "Test payment simulator",
    )?.state,
    "warn",
  );
  assert.equal(
    status(
      { ENABLE_SIMULATED_PAYMENT: "true", NODE_ENV: "development" },
      "Test payment simulator",
    )?.state,
    "on",
  );
});

test("the gateway warns when production is still in sandbox, and is fine live", () => {
  const keys = { SSLCOMMERZ_STORE_ID: "s", SSLCOMMERZ_STORE_PASSWORD: "p" };
  const name = "Online payments (SSLCOMMERZ)";
  assert.equal(status({}, name)?.state, "off");
  assert.equal(status({ ...keys, NODE_ENV: "development" }, name)?.state, "on");
  assert.equal(status({ ...keys, NODE_ENV: "production" }, name)?.state, "warn");
  assert.equal(
    status({ ...keys, NODE_ENV: "production", SSLCOMMERZ_MODE: "live" }, name)?.state,
    "on",
  );
});

test("demo courier and demo OTP are flagged when they reach production", () => {
  assert.equal(
    status({ COURIER_PROVIDER: "mock", NODE_ENV: "production" }, "Courier booking")
      ?.state,
    "warn",
  );
  assert.equal(status({ COURIER_PROVIDER: "mock" }, "Courier booking")?.state, "on");
  const otp = "Cash-on-delivery phone confirmation";
  assert.equal(status({ COD_REQUIRE_OTP: "true" }, otp)?.state, "warn");
  assert.equal(
    status({ COD_REQUIRE_OTP: "true", SMS_PROVIDER: "demo" }, otp)?.state,
    "on",
  );
  assert.equal(
    status({ COD_REQUIRE_OTP: "true", SMS_PROVIDER: "demo", NODE_ENV: "production" }, otp)
      ?.state,
    "warn",
  );
});

test("secret values are never included in the report", () => {
  const secrets = ["re_Zq81mdlkj", "Xv20service9", "Lm55cronvalue1", "Gw99storepass"];
  const text = JSON.stringify(
    getIntegrationStatus({
      RESEND_API_KEY: secrets[0],
      EMAIL_FROM: "NEXORA <a@b.c>",
      SUPABASE_SERVICE_ROLE_KEY: secrets[1],
      SUPABASE_URL: "https://x.supabase.co",
      CRON_SECRET: secrets[2],
      SSLCOMMERZ_STORE_ID: "store",
      SSLCOMMERZ_STORE_PASSWORD: secrets[3],
    }),
  );
  for (const secret of secrets) assert.ok(!text.includes(secret), `${secret} leaked`);
});
