import assert from "node:assert/strict";
import test from "node:test";

import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from "../../src/lib/security-headers";

const prod = {
  isDev: false,
  storageHost: null,
  allowInlineScripts: true,
  httpsSite: true,
};
const header = (options = prod, key: string) =>
  buildSecurityHeaders(options).find((h) => h.key === key)?.value;

test("production policy never allows eval, plugins, framing or foreign bases", () => {
  const csp = buildContentSecurityPolicy(prod);
  assert.ok(!csp.includes("unsafe-eval"));
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /base-uri 'self'/);
  assert.match(csp, /form-action 'self'/);
  assert.match(csp, /default-src 'self'/);
});

test("scripts and connections are limited to this site", () => {
  const csp = buildContentSecurityPolicy(prod);
  assert.match(csp, /script-src 'self' 'unsafe-inline'/);
  assert.match(csp, /connect-src 'self'(;|$)/);
  assert.ok(!/https?:\/\/[^ ;]*/.test(csp.match(/script-src[^;]*/)![0]));
});

test("only the configured storage host may serve extra images", () => {
  assert.ok(!buildContentSecurityPolicy(prod).includes("supabase"));
  const csp = buildContentSecurityPolicy({ ...prod, storageHost: "abc.supabase.co" });
  assert.match(csp, /img-src 'self' data: blob: https:\/\/abc\.supabase\.co/);
});

test("development gets eval and websockets for hot reload, and no HTTPS-only rules", () => {
  const csp = buildContentSecurityPolicy({ ...prod, isDev: true, httpsSite: false });
  assert.match(csp, /'unsafe-eval'/);
  assert.match(csp, /ws:/);
  assert.ok(!csp.includes("upgrade-insecure-requests"));
});

test("HSTS and upgrade-insecure-requests are sent only for a real HTTPS site", () => {
  assert.ok(header(prod, "Strict-Transport-Security")?.includes("max-age=31536000"));
  assert.ok(buildContentSecurityPolicy(prod).includes("upgrade-insecure-requests"));
  const local = { ...prod, httpsSite: false };
  assert.equal(header(local, "Strict-Transport-Security"), undefined);
  assert.ok(!buildContentSecurityPolicy(local).includes("upgrade-insecure-requests"));
});

test("the standard hardening headers are always present", () => {
  for (const key of [
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "Cross-Origin-Opener-Policy",
  ]) {
    assert.ok(header({ ...prod, httpsSite: false }, key), `${key} missing`);
  }
  assert.equal(header(prod, "X-Content-Type-Options"), "nosniff");
});
