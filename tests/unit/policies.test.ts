import assert from "node:assert/strict";
import test from "node:test";

import { POLICIES, POLICY_SLUGS } from "../../src/content/policies";
import { getStoreContact } from "../../src/lib/store-contact";

test("every policy slug has a page with real content (except contact, which uses live details)", () => {
  for (const slug of POLICY_SLUGS) {
    const policy = POLICIES[slug];
    assert.equal(policy.slug, slug);
    assert.ok(policy.title && policy.summary);
    if (slug !== "contact")
      assert.ok(policy.sections.length > 0, `${slug} has no sections`);
  }
});

test("until the owner decides, no policy invents a delivery time, refund period or warranty", () => {
  const text = JSON.stringify(POLICIES);
  assert.ok(
    !/\b\d+\s*(day|days|hour|hours|week|weeks)\b/i.test(text),
    "a time period was invented",
  );
  assert.ok(
    !/money[- ]back|full refund|free (shipping|delivery)|lifetime|guarantee/i.test(text),
  );
});

test("contact details are optional and blank values count as missing", () => {
  assert.deepEqual(getStoreContact({}), { email: null, phone: null, address: null });
  assert.equal(
    getStoreContact({ STORE_CONTACT_EMAIL: "  ", STORE_PHONE: "017" }).email,
    null,
  );
  assert.equal(getStoreContact({ STORE_PHONE: " 017 " }).phone, "017");
});
