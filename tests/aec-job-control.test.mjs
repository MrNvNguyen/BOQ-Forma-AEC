import assert from "node:assert/strict";
import test from "node:test";

import {
  aecJobLeaseRetryAfterSeconds,
  createAecJobLeaseMarker,
  isAecJobLeaseActive,
  isObjectStorageRateLimited,
  parseAecJobLeaseExpiry,
} from "../lib/aec-job-control.ts";

test("creates and expires a per-job AEC processing lease", () => {
  const marker = createAecJobLeaseMarker(1_000, 10_000);
  assert.equal(marker, "AEC_BUSY:11000");
  assert.equal(parseAecJobLeaseExpiry(marker), 11_000);
  assert.equal(isAecJobLeaseActive(marker, 10_999), true);
  assert.equal(isAecJobLeaseActive(marker, 11_000), false);
});

test("uses a short bounded delay while another request owns the job", () => {
  assert.equal(aecJobLeaseRetryAfterSeconds("AEC_BUSY:12000", 10_000), 2);
  assert.equal(aecJobLeaseRetryAfterSeconds("AEC_BUSY:90000", 10_000), 8);
  assert.equal(aecJobLeaseRetryAfterSeconds(null, 10_000), 2);
});

test("recognizes Cloudflare R2 hot-object read limit 10058", () => {
  assert.equal(
    isObjectStorageRateLimited(
      new Error(
        "get: Reduce your rate of simultaneous reads on the same object. (10058)",
      ),
    ),
    true,
  );
  assert.equal(isObjectStorageRateLimited({ code: 10058 }), true);
  assert.equal(isObjectStorageRateLimited(new Error("Network timeout")), false);
});
