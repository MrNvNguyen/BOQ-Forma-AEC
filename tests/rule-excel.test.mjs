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

const sampleRule = {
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
};

test("round-trips exported mapping rows back into rule objects", () => {
  const parsed = excel.parseMappingRuleExcelRows(
    excel.mappingRulesToExcelRows([sampleRule]),
  );

  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.rules.length, 1);
  assert.equal(parsed.rules[0].code, sampleRule.code);
  assert.equal(parsed.rules[0].categoryKey, sampleRule.categoryKey);
  assert.equal(parsed.rules[0].matchParameterValues, sampleRule.matchParameterValues);
  assert.equal(parsed.rules[0].formulaMode, "length");
  assert.equal(parsed.rules[0].priority, 10);
});

test("rejects incomplete system conditions and missing required fields", () => {
  const parsed = excel.parseMappingRuleExcelRows([
    {
      "Mã công tác BIM": "QS-BAD",
      "Tên công tác": "Thiếu parameter",
    },
    {
      "Revit Category": "Pipes",
      "Bộ môn": "Cấp thoát nước",
      "Mã công tác BIM": "QS-SYS",
      "Tên công tác": "Ống",
      "Parameter khối lượng": "CURVE_ELEM_LENGTH",
      "Công thức QS": "Dài",
      "ĐVT": "m",
      "Parameter điều kiện": "System Type",
    },
  ]);

  assert.equal(parsed.rules.length, 0);
  assert.equal(parsed.errors.length, 2);
  assert.match(parsed.errors[0], /thiếu Category/);
  assert.match(parsed.errors[1], /Parameter nhận diện/);
});

test("treats placeholder norm codes as empty and keeps the last duplicate code", () => {
  const parsed = excel.parseMappingRuleExcelRows([
    {
      "Revit Category": "Walls",
      "Revit Category Key": "OST_Walls",
      "Bộ môn": "Kiến trúc",
      "Mã công tác BIM": "KT-TX-001",
      "Mã định mức/nhóm": "Chưa xác định",
      "Tên công tác": "Xây tường bản 1",
      "Parameter khối lượng": "HOST_AREA_COMPUTED",
      "Công thức QS": "Diện tích",
      "ĐVT": "m²",
    },
    {
      "Revit Category": "Walls",
      "Revit Category Key": "OST_Walls",
      "Bộ môn": "Kiến trúc",
      "Mã công tác BIM": "KT-TX-001",
      "Mã định mức/nhóm": "AE.82000",
      "Tên công tác": "Xây tường bản 2",
      "Parameter khối lượng": "HOST_AREA_COMPUTED",
      "Công thức QS": "Diện tích",
      "ĐVT": "m²",
    },
  ]);

  assert.equal(parsed.rules.length, 1);
  assert.equal(parsed.rules[0].workItem, "Xây tường bản 2");
  assert.equal(parsed.rules[0].normCode, "AE.82000");
  assert.match(parsed.errors[0], /trùng/);
});

test("merges imported rules by BIM work code without deleting others", () => {
  const merged = excel.mergeImportedMappingRules(
    [
      { id: "keep", code: "KEEP-001", workItem: "Giữ nguyên" },
      { id: "old", code: "KT-TX-001", workItem: "Cũ" },
    ],
    [
      { ...sampleRule, code: "KT-TX-001", workItem: "Mới" },
      { ...sampleRule, code: "QS-NEW-001", workItem: "Thêm mới" },
    ],
    (current, incoming) => ({
      id: current?.id || "created",
      code: incoming.code,
      workItem: incoming.workItem,
    }),
  );

  assert.equal(merged.added, 1);
  assert.equal(merged.updated, 1);
  assert.deepEqual(
    merged.rules.map((rule) => [rule.id, rule.code, rule.workItem]),
    [
      ["keep", "KEEP-001", "Giữ nguyên"],
      ["old", "KT-TX-001", "Mới"],
      ["created", "QS-NEW-001", "Thêm mới"],
    ],
  );
});
