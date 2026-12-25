import "./setup";

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import {
  addProductImage,
  deleteProductImage,
  makePrimaryImage,
} from "../../src/lib/admin-images";
import { MAX_IMAGES_PER_PRODUCT, MAX_IMAGE_BYTES } from "../../src/lib/image-validation";
import { prisma } from "../../src/lib/prisma";
import type { ImageStorage } from "../../src/lib/storage";
import { createFixtures, rejectsWith } from "./fixtures";

const fx = createFixtures();
let admin: { id: string; email: string };

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);

/** In-memory stand-in for Supabase Storage, so the logic is testable offline. */
function fakeStorage() {
  const files = new Map<string, string>();
  const storage: ImageStorage = {
    upload: async (path, _bytes, contentType) => void files.set(path, contentType),
    remove: async (paths) => paths.forEach((path) => files.delete(path)),
  };
  return { files, storage };
}

before(async () => {
  await fx.setup();
  const id = await fx.createUser("img-admin", { role: "ADMIN" });
  admin = { id, email: `${id}@example.test` };
});
after(() => fx.cleanup());

const rows = (productId: string) =>
  prisma.productImage.findMany({ where: { productId }, orderBy: { position: "asc" } });

describe("product images", () => {
  test("a valid image is stored under the product with the next position", async () => {
    const productId = await fx.createProduct("img-basic", 1);
    const { files, storage } = fakeStorage();

    await addProductImage(admin, storage, { productId, bytes: JPEG, alt: "Front view" });
    await addProductImage(admin, storage, { productId, bytes: PNG, alt: "" });

    const saved = await rows(productId);
    assert.deepEqual(
      saved.map((r) => r.position),
      [0, 1],
    );
    assert.equal(saved[0].alt, "Front view");
    assert.equal(
      saved[1].alt,
      "img-basic",
      "blank alt text falls back to the product name",
    );
    assert.ok(
      saved[0].path.startsWith(`products/${productId}/`) &&
        saved[0].path.endsWith(".jpg"),
    );
    assert.equal(files.size, 2);
  });

  test("anything that is not a JPEG, PNG or WebP is refused before upload", async () => {
    const productId = await fx.createProduct("img-bad", 1);
    const { files, storage } = fakeStorage();
    const svg = Uint8Array.from(Buffer.from("<svg><script>alert(1)</script></svg>"));

    await rejectsWith(
      addProductImage(admin, storage, { productId, bytes: svg, alt: "" }),
      /JPEG, PNG or WebP/,
    );
    await rejectsWith(
      addProductImage(admin, storage, { productId, bytes: Uint8Array.from([]), alt: "" }),
      /Choose an image/,
    );
    assert.equal(files.size, 0);
    assert.equal((await rows(productId)).length, 0);
  });

  test("oversized files are refused", async () => {
    const productId = await fx.createProduct("img-big", 1);
    const { storage } = fakeStorage();
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(JPEG);
    await rejectsWith(
      addProductImage(admin, storage, { productId, bytes: big, alt: "" }),
      /larger than 4 MB/,
    );
  });

  test("a product cannot exceed the image limit, and refused uploads leave no orphaned files", async () => {
    const productId = await fx.createProduct("img-limit", 1);
    const { files, storage } = fakeStorage();

    const outcomes = await Promise.allSettled(
      Array.from({ length: MAX_IMAGES_PER_PRODUCT + 3 }, () =>
        addProductImage(admin, storage, { productId, bytes: JPEG, alt: "" }),
      ),
    );

    assert.equal(
      outcomes.filter((o) => o.status === "fulfilled").length,
      MAX_IMAGES_PER_PRODUCT,
    );
    assert.equal((await rows(productId)).length, MAX_IMAGES_PER_PRODUCT);
    assert.equal(
      files.size,
      MAX_IMAGES_PER_PRODUCT,
      "files for refused uploads must be removed again",
    );
  });

  test("deleting an image removes the file and keeps positions contiguous", async () => {
    const productId = await fx.createProduct("img-delete", 1);
    const { files, storage } = fakeStorage();
    for (let i = 0; i < 3; i++)
      await addProductImage(admin, storage, { productId, bytes: JPEG, alt: `#${i}` });
    const [first, second, third] = await rows(productId);

    await deleteProductImage(admin, storage, second.id);

    const left = await rows(productId);
    assert.deepEqual(
      left.map((r) => [r.alt, r.position]),
      [
        [first.alt, 0],
        [third.alt, 1],
      ],
    );
    assert.equal(files.has(second.path), false);
    assert.equal(files.size, 2);
    await rejectsWith(deleteProductImage(admin, storage, second.id), /no longer exists/);
  });

  test("making an image primary moves it to the front and shifts the others", async () => {
    const productId = await fx.createProduct("img-primary", 1);
    const { storage } = fakeStorage();
    for (let i = 0; i < 3; i++)
      await addProductImage(admin, storage, { productId, bytes: JPEG, alt: `#${i}` });
    const [, , third] = await rows(productId);

    await makePrimaryImage(admin, third.id);

    assert.deepEqual(
      (await rows(productId)).map((r) => [r.alt, r.position]),
      [
        ["#2", 0],
        ["#0", 1],
        ["#1", 2],
      ],
    );
    await makePrimaryImage(admin, third.id); // already primary: no change, no error
    assert.equal((await rows(productId))[0].alt, "#2");
  });

  test("every image change is audited, and a missing product is refused", async () => {
    const productId = await fx.createProduct("img-audit", 1);
    const { storage } = fakeStorage();
    await addProductImage(admin, storage, { productId, bytes: JPEG, alt: "" });
    const [image] = await rows(productId);
    await deleteProductImage(admin, storage, image.id);

    const actions = (await prisma.auditLog.findMany({ where: { entityId: productId } }))
      .map((e) => e.action)
      .sort();
    assert.deepEqual(actions, ["product.image_add", "product.image_delete"]);
    await rejectsWith(
      addProductImage(admin, storage, { productId: "nope", bytes: JPEG, alt: "" }),
      /no longer exists/,
    );
  });
});
