import assert from "node:assert/strict";
import test from "node:test";

import { hasDedicatedAutodeskOAuthConfig } from "../lib/autodesk-oauth-config.ts";

test("requires a dedicated Traditional Web App credential pair", () => {
  assert.equal(
    hasDedicatedAutodeskOAuthConfig({
      AUTODESK_OAUTH_CLIENT_ID: "forma-oauth-client",
      AUTODESK_OAUTH_CLIENT_SECRET: "forma-oauth-secret",
    }),
    true,
  );
  assert.equal(
    hasDedicatedAutodeskOAuthConfig({
      AUTODESK_OAUTH_CLIENT_ID: "forma-oauth-client",
    }),
    false,
  );
  assert.equal(
    hasDedicatedAutodeskOAuthConfig({
      AUTODESK_OAUTH_CLIENT_SECRET: "forma-oauth-secret",
    }),
    false,
  );
});
