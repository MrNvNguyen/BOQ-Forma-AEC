import assert from "node:assert/strict";
import test from "node:test";

import {
  JOB_API_CONTRACT_VERSION,
  getJobApiContractError,
  isCurrentJobApiContract,
  normalizeRevitVersionInput,
} from "../lib/job-contract.ts";

test("accepts only the current browser-to-job API contract", () => {
  assert.equal(isCurrentJobApiContract(JOB_API_CONTRACT_VERSION), true);
  assert.equal(isCurrentJobApiContract(String(JOB_API_CONTRACT_VERSION)), true);
  assert.equal(isCurrentJobApiContract(undefined), false);
  assert.equal(isCurrentJobApiContract(JOB_API_CONTRACT_VERSION + 1), false);
});

test("normalizes numeric and labelled Revit versions", () => {
  assert.equal(normalizeRevitVersionInput(2025), 2025);
  assert.equal(normalizeRevitVersionInput("2025"), 2025);
  assert.equal(normalizeRevitVersionInput("Revit 2025"), 2025);
  assert.equal(normalizeRevitVersionInput("Autodesk Revit 2025"), 2025);
  assert.equal(normalizeRevitVersionInput(null), null);
  assert.equal(normalizeRevitVersionInput("unknown"), null);
});

test("explains that a legacy open tab must refresh before job creation", () => {
  const error = getJobApiContractError(undefined);
  assert.equal(error?.status, 409);
  assert.equal(error?.code, "CLIENT_REFRESH_REQUIRED");
  assert.match(error?.message || "", /Ctrl\+F5/);
  assert.equal(getJobApiContractError(JOB_API_CONTRACT_VERSION), null);
});
