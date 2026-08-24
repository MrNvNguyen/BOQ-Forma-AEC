import assert from "node:assert/strict";
import test from "node:test";

import {
  D1_MAX_BOUND_PARAMETERS,
  chunkForD1Insert,
} from "../lib/d1-batching.ts";

test("chunks a large system-aware QS rule set below the D1 bind-parameter limit", () => {
  const rules = Array.from({ length: 200 }, (_, index) => index + 1);
  const chunks = chunkForD1Insert(rules, 21);

  assert.equal(chunks.length, 50);
  assert.equal(chunks.flat().length, 200);
  assert.equal(
    chunks.every(
      (chunk) => chunk.length * 21 <= D1_MAX_BOUND_PARAMETERS,
    ),
    true,
  );
});
