import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";

async function loadModule(path) {
  const source = await import("node:fs/promises").then((fs) => fs.readFile(path, "utf8"));
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
}

const excel = await loadModule(new URL("../lib/boq-excel.ts", import.meta.url));

test("short identifier lists remain visible in the BOQ sheet", () => {
  assert.equal(excel.identifiersForExcelCell(["101", "102"]), "101 | 102");
});

test("large identifier lists are redirected to the trace sheet", () => {
  const identifiers = Array.from({ length: 8_000 }, (_, index) => `ELEMENT-${index + 1}`);
  const value = excel.identifiersForExcelCell(identifiers, "Truy vết ID");

  assert.equal(value, "8.000 ID — xem sheet Truy vết ID");
  assert.ok(value.length < excel.EXCEL_MAX_CELL_TEXT_LENGTH);
});

test("identifier normalization removes blanks and duplicates", () => {
  assert.deepEqual(excel.uniqueExcelIdentifiers([" 12 ", "", "12", null, "13"]), ["12", "13"]);
  assert.equal(excel.identifierTraceLength(["12", "13"], ["u-1"]), 2);
});
