import test from "node:test";
import assert from "node:assert/strict";
import { validPackage, validDomain, distanceMeters, validTimeZone } from "file:///tmp/stage2.mjs";

test("accepts valid Android package names", () => {
  assert.equal(validPackage("com.example.app"), true);
  assert.equal(validPackage("org.mozilla.firefox"), true);
});
test("rejects malformed Android package names", () => {
  assert.equal(validPackage("com"), false);
  assert.equal(validPackage("com.example;DROP"), false);
  assert.equal(validPackage(""), false);
});
test("accepts and rejects web domains", () => {
  assert.equal(validDomain("example.com"), true);
  assert.equal(validDomain("https://sub.example.org/"), true);
  assert.equal(validDomain("not a domain"), false);
  assert.equal(validDomain("localhost"), false);
});
test("validates IANA time-zone names", () => {
  assert.equal(validTimeZone("UTC"), true);
  assert.equal(validTimeZone("Asia/Kabul"), true);
  assert.equal(validTimeZone("Not/A_Timezone"), false);
  assert.equal(validTimeZone(""), false);
});
test("calculates zero distance for identical coordinates", () => {
  assert.equal(distanceMeters(36.7, 68.9, 36.7, 68.9), 0);
});
test("calculates approximately 111 km for one degree latitude", () => {
  const distance = distanceMeters(0, 0, 1, 0);
  assert.ok(distance > 111000 && distance < 112000);
});
