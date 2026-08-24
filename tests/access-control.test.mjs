import assert from "node:assert/strict";
import test from "node:test";

import {
  getAuthenticatedUserEmail,
  isAllowedOneCadEmail,
  OneCadAccessError,
} from "../lib/runtime.ts";

test("allows exact OneCAD company domain and the owner administrator", () => {
  assert.equal(isAllowedOneCadEmail("qs@onecadvn.com"), true);
  assert.equal(isAllowedOneCadEmail(" BIM@ONECADVN.COM "), true);
  assert.equal(isAllowedOneCadEmail("eng.vnnguyen@gmail.com"), true);
});

test("rejects missing, unrelated and lookalike domains", () => {
  assert.equal(isAllowedOneCadEmail(null), false);
  assert.equal(isAllowedOneCadEmail("person@example.com"), false);
  assert.equal(isAllowedOneCadEmail("person@sub.onecadvn.com"), false);
  assert.equal(isAllowedOneCadEmail("person@onecadvn.com.example.com"), false);
});

test("normalizes an authenticated OneCAD request email", () => {
  const request = new Request("https://bim-boq-qs.example/api/jobs", {
    headers: { "oai-authenticated-user-email": " BIM@ONECADVN.COM " },
  });
  assert.equal(getAuthenticatedUserEmail(request), "bim@onecadvn.com");
});

test("allows the isolated agent-preview hostname without weakening production", () => {
  const request = new Request("http://terminal.local:4173/api/health");
  assert.equal(getAuthenticatedUserEmail(request), "local-preview@onecadvn.com");
});

test("denies a production request without an allowed identity", () => {
  const request = new Request("https://bim-boq-qs.example/api/jobs", {
    headers: { "oai-authenticated-user-email": "person@example.com" },
  });
  assert.throws(
    () => getAuthenticatedUserEmail(request),
    (error) =>
      error instanceof OneCadAccessError &&
      error.status === 403 &&
      error.code === "DOMAIN_NOT_ALLOWED",
  );
});
