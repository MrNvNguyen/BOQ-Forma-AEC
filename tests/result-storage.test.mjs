import assert from "node:assert/strict";
import test from "node:test";

import { putResultJsonToBucket } from "../lib/result-storage.ts";

test("stores large BOQ JSON as an R2 object with private JSON metadata", async () => {
  const calls = [];
  const bucket = {
    get: async () => null,
    put: async (...args) => {
      calls.push(args);
      return null;
    },
  };
  const resultJson = JSON.stringify({
    summary: { sourceElementCount: 51_392, boqRowCount: 43_770 },
    boqRows: [{ workCode: "KT-CC-006", quantity: 9 }],
  });

  await putResultJsonToBucket(
    bucket,
    "jobs/architecture/output/result.json",
    resultJson,
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "jobs/architecture/output/result.json");
  assert.equal(calls[0][1], resultJson);
  assert.equal(
    calls[0][2].httpMetadata.contentType,
    "application/json; charset=utf-8",
  );
  assert.equal(calls[0][2].httpMetadata.cacheControl, "private, no-store");
});
