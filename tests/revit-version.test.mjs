import assert from "node:assert/strict";
import test from "node:test";

import {
  canProcessRevitVersion,
  classifyRevitVersion,
  detectRevitVersionFromBytes,
  revitCompatibilityLabel,
} from "../lib/revit-version.ts";

test("detects the BasicFileInfo format from an unaligned UTF-16LE RVT header", () => {
  const prefix = Buffer.from([0xd0, 0xcf, 0x11]);
  const basicFileInfo = Buffer.from(
    "Autodesk Revit\r\nFormat: 2027\r\nBuild: 20260417_1515(x64)",
    "utf16le",
  );
  const bytes = new Uint8Array(Buffer.concat([prefix, basicFileInfo]));
  assert.equal(detectRevitVersionFromBytes(bytes), 2027);
});

test("uses an ASCII fallback when version metadata is not UTF-16LE", () => {
  const bytes = new TextEncoder().encode("header Autodesk Revit 2025 footer");
  assert.equal(detectRevitVersionFromBytes(bytes), 2025);
});

test("classifies Revit 2023-2026 as supported and Revit 2027 as caution", () => {
  for (const version of [2023, 2024, 2025, 2026]) {
    assert.equal(classifyRevitVersion(version), "supported");
    assert.equal(canProcessRevitVersion(version), true);
  }
  assert.equal(classifyRevitVersion(2027), "caution");
  assert.equal(revitCompatibilityLabel("caution"), "Cần xác nhận Revit 2027");
  assert.equal(canProcessRevitVersion(2027), true);
});

test("blocks older, future and unidentified versions", () => {
  assert.equal(classifyRevitVersion(2022), "unsupported");
  assert.equal(classifyRevitVersion(2028), "unsupported");
  assert.equal(classifyRevitVersion(null), "unknown");
  assert.equal(canProcessRevitVersion(2022), false);
  assert.equal(canProcessRevitVersion(2028), false);
  assert.equal(canProcessRevitVersion(null), false);
});
