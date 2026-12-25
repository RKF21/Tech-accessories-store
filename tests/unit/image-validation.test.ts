import assert from "node:assert/strict";
import test from "node:test";

import { detectImageType } from "../../src/lib/image-validation";

const bytes = (...values: number[]) => Uint8Array.from(values);
const ascii = (text: string) => Uint8Array.from(Buffer.from(text, "latin1"));

test("real image signatures are recognised", () => {
  assert.equal(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10)), "image/jpeg");
  assert.equal(
    detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0)),
    "image/png",
  );
  assert.equal(
    detectImageType(
      Uint8Array.from([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBPVP8 ")]),
    ),
    "image/webp",
  );
});

test("files that only claim to be images are rejected", () => {
  assert.equal(
    detectImageType(
      ascii("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"),
    ),
    null,
  );
  assert.equal(detectImageType(ascii("<html><script>alert(1)</script></html>")), null);
  assert.equal(detectImageType(ascii("GIF89a....")), null);
  assert.equal(detectImageType(ascii("%PDF-1.7")), null);
  assert.equal(detectImageType(Uint8Array.from([])), null);
});

test("a RIFF file that is not WebP (for example WAV) is rejected", () => {
  assert.equal(
    detectImageType(
      Uint8Array.from([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WAVEfmt ")]),
    ),
    null,
  );
});
