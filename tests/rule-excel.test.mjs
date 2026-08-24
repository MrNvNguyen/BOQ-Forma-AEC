import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";

async function loadModule(path) {
  const source = await import("node:fs/promises").then((fs) =>
    fs.readFile(path, "utf8"),
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return import(
    `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
  );
}

const excel = await loadModule(new URL("../lib/rule-excel.ts", import.meta.url));

test("exports every QS mapping field needed for audit and re-use", () => {
  const [row] = excel.mappingRulesToExcelRows([
    {
      category: "Pipes",
      categoryKey: "OST_PipeCurves",
      discipline: "Cấp thoát nước",
      systemCode: "CWS",
      systemName: "Hệ cấp nước lạnh sinh hoạt",
      matchParameterNames: "System Type && Material && Schedule/Type",
      matchParameterValues: "CWS|Cold Water && PPR && PN20",
      familyPattern: "PPR",
      typePattern: "PN20",
      code: "MEP-ON-CWS",
      normCode: "BB.30000–BB.50000",
      workItem: "Đường ống cấp nước lạnh",
      source: "CURVE_ELEM_LENGTH",
      formula: "Tổng chiều dài",
      formulaMode: "length",
      unit: "m",
      priority: 10,
    },
  ]);

  assert.equal(row["Revit Category Key"], "OST_PipeCurves");
  assert.equal(row["Parameter điều kiện"], "System Type && Material && Schedule/Type");
  assert.equal(row["Giá trị điều kiện"], "CWS|Cold Water && PPR && PN20");
  assert.equal(row["Mã công tác BIM"], "MEP-ON-CWS");
  assert.equal(row["Công thức hệ thống"], "length");
  assert.equal(row["Mức ưu tiên"], 10);
});

test("creates a stable Vietnamese-safe mapping workbook filename", () => {
  const name = excel.mappingRulesExcelFileName(
    "Cấp thoát nước",
    new Date(2026, 7, 24),
  );
  assert.equal(
    name,
    "BIM_BOQ_Quy_tac_anh_xa_QS_Cap_thoat_nuoc_2026-08-24.xlsx",
  );
});
