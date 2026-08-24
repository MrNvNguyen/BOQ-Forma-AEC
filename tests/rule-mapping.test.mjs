import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_QS_RULES } from "../lib/default-qs-rules.ts";
import {
  buildModelDerivativeResult,
  enrichPropertiesWithObjectTree,
} from "../lib/model-derivative-boq.ts";
import { filterRulesByModelDiscipline } from "../lib/rule-scope.ts";
import {
  MATERIAL_PARAMETER_ALIASES,
  SYSTEM_PARAMETER_ALIASES,
} from "../lib/technical-systems.ts";
import { TECHNICAL_SYSTEMS } from "../lib/technical-systems.ts";

const extractionRules = DEFAULT_QS_RULES.map((rule) => ({
  ...rule,
  enabled: true,
}));

test("ships a complete Architecture, Structure and MEPF baseline", () => {
  const counts = DEFAULT_QS_RULES.reduce((result, rule) => {
    result[rule.discipline] = (result[rule.discipline] || 0) + 1;
    return result;
  }, {});

  assert.equal(DEFAULT_QS_RULES.length, 181);
  assert.deepEqual(counts, {
    "Kiến trúc": 16,
    "Kết cấu": 11,
    HVAC: 67,
    "Cấp thoát nước": 31,
    PCCC: 21,
    Điện: 35,
  });
  assert.equal(TECHNICAL_SYSTEMS.length, 35);
  assert.equal(
    DEFAULT_QS_RULES.filter((rule) => rule.systemCode).length,
    119,
  );
  assert.equal(
    new Set(DEFAULT_QS_RULES.map((rule) => rule.workCode)).size,
    DEFAULT_QS_RULES.length,
  );
  assert.equal(
    DEFAULT_QS_RULES.filter((rule) => rule.systemCode).every(
      (rule) =>
        rule.systemName &&
        rule.matchParameterNames &&
        rule.matchParameterValues,
    ),
    true,
  );
  assert.equal(
    DEFAULT_QS_RULES.every(
      (rule) => rule.normCode && !rule.normCode.toLocaleLowerCase("vi").includes("chờ pdf"),
    ),
    true,
  );
});

test("maps nested APS category properties for a structural model", () => {
  const result = buildModelDerivativeResult(
    [
      {
        objectid: 1,
        name: "Column 01",
        properties: {
          "Identity Data": {
            Category: "Structural Columns",
            Type: "Concrete Column 400x600",
            Description: "Cột bê tông cốt thép",
          },
          Constraints: { "Reference Level": "Tầng 03" },
          Dimensions: { Volume: "2.5 m³", Width: "400 mm", Height: "600 mm" },
        },
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "Kết cấu"),
    { sourceModel: "New Construction" },
  );

  assert.equal(result.summary.elementCount, 1);
  assert.equal(result.summary.matchedElementCount, 1);
  assert.equal(result.boqRows[0].workCode, "CT-BT-003");
  assert.equal(result.boqRows[0].quantity, 2.5);
  assert.equal(result.boqRows[0].discipline, "Kết cấu");
  assert.equal(result.boqRows[0].normCode, "AF.32200");
  assert.equal(result.boqRows[0].needsReview, true);
  assert.equal(result.boqRows[0].level, "Tầng 03");
  assert.equal(result.boqRows[0].elementType, "Concrete Column 400x600");
  assert.equal(result.boqRows[0].dimensions, "W 400 mm × H 600 mm");
  assert.equal(result.boqRows[0].dimensionParameters.width, "400 mm");
  assert.equal(result.boqRows[0].dimensionParameters.height, "600 mm");
  assert.equal(result.boqRows[0].description, "Cột bê tông cốt thép");
});

test("inherits Revit Category from the APS object tree", () => {
  const collection = enrichPropertiesWithObjectTree(
    [
      { objectid: 1, name: "Structural Columns" },
      {
        objectid: 2,
        name: "M_Concrete-Rectangular-Column [1678891]",
        externalId: "revit-column-1",
        properties: { Dimensions: { Volume: "1.75 m³" } },
      },
    ],
    [
      {
        objectid: 100,
        name: "New Construction",
        objects: [
          {
            objectid: 101,
            name: "Tầng 02",
            objects: [
              {
                objectid: 1,
                name: "Structural Columns",
                objects: [
                  { objectid: 2, name: "M_Concrete-Rectangular-Column [1678891]" },
                ],
              },
            ],
          },
        ],
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "Kết cấu"),
  );
  const result = buildModelDerivativeResult(
    collection,
    filterRulesByModelDiscipline(extractionRules, "Kết cấu"),
    { sourceModel: "New Construction" },
  );

  assert.equal(result.summary.elementCount, 1);
  assert.equal(result.summary.matchedElementCount, 1);
  assert.equal(result.boqRows[0].workCode, "CT-BT-003");
  assert.equal(result.boqRows[0].quantity, 1.75);
  assert.equal(result.boqRows[0].level, "Tầng 02");
});

test("inherits Door Level when APS places Level below Category, Family and Type", () => {
  const collection = enrichPropertiesWithObjectTree(
    [
      {
        objectid: 204,
        name: "M_Door-Passage-Single-Flush [548921]",
        externalId: "door-on-level-07",
        properties: {
          Identity: { Category: "Doors", Type: "M_Door-Passage-Single-Flush" },
          Constraints: { "Level Offset": "0 mm" },
          Dimensions: { Width: "900 mm", Height: "2200 mm" },
        },
      },
    ],
    [
      {
        objectid: 200,
        name: "Doors",
        objects: [
          {
            objectid: 201,
            name: "M_Door-Passage",
            objects: [
              {
                objectid: 202,
                name: "M_Door-Passage-Single-Flush",
                objects: [
                  {
                    objectid: 203,
                    name: "TẦNG 07",
                    objects: [
                      {
                        objectid: 204,
                        name: "M_Door-Passage-Single-Flush [548921]",
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "Kiến trúc"),
  );
  const result = buildModelDerivativeResult(
    collection,
    filterRulesByModelDiscipline(extractionRules, "Kiến trúc"),
    { sourceModel: "Architecture" },
  );

  assert.equal(result.summary.matchedElementCount, 1);
  assert.equal(result.boqRows[0].sourceCategory, "Doors");
  assert.equal(result.boqRows[0].level, "TẦNG 07");
  assert.equal(result.boqRows[0].elementType, "M_Door-Passage-Single-Flush");
});

test("reads localized hosted-family Level parameters", () => {
  const result = buildModelDerivativeResult(
    [
      {
        objectid: 205,
        externalId: "localized-door",
        properties: {
          Identity: { Category: "Doors", Type: "D-1200x2200" },
          Constraints: { "Tầng liên kết": "Tầng 09" },
        },
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "Kiến trúc"),
    { sourceModel: "Architecture" },
  );

  assert.equal(result.boqRows[0].level, "Tầng 09");
});

test("does not count APS Door family/type branches as placed instances", () => {
  const collection = enrichPropertiesWithObjectTree(
    [
      {
        objectid: 300,
        name: "M_Door-Passage-Single-Flush",
        externalId: "revit-door-type-guid",
        properties: {
          Identity: { Category: "Doors", Type: "M_Door-Passage-Single-Flush" },
        },
      },
      {
        objectid: 301,
        name: "M_Door-Passage-Single-Flush [812341]",
        externalId: "revit-door-instance-guid",
        properties: {
          Identity: { Category: "Doors", Type: "M_Door-Passage-Single-Flush" },
          Constraints: { Level: "Tầng 03" },
        },
      },
    ],
    [
      {
        objectid: 299,
        name: "Doors",
        objects: [
          {
            objectid: 300,
            name: "M_Door-Passage-Single-Flush",
            objects: [
              {
                objectid: 301,
                name: "M_Door-Passage-Single-Flush [812341]",
              },
            ],
          },
        ],
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "Kiến trúc"),
  );
  const result = buildModelDerivativeResult(
    collection,
    filterRulesByModelDiscipline(extractionRules, "Kiến trúc"),
    { sourceModel: "Architecture" },
  );

  assert.equal(result.summary.elementCount, 1);
  assert.equal(result.summary.matchedElementCount, 1);
  assert.equal(result.boqRows.length, 1);
  assert.equal(result.boqRows[0].level, "Tầng 03");
  assert.equal(result.boqRows[0].quantity, 1);
});

test("selects the positive formatted Volume instead of a false or raw wrapper value", () => {
  const result = buildModelDerivativeResult(
    [
      {
        objectid: 3,
        name: "Column 03",
        externalId: "revit-column-3",
        properties: {
          Identity: { Category: "Structural Columns" },
          Dimensions: {
            "Volume Calculation Enable": false,
            Volume: {
              rawValue: 88.286667,
              displayValue: "2.5 m³",
            },
          },
        },
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "Kết cấu"),
    { sourceModel: "New Construction" },
  );

  assert.equal(result.summary.matchedElementCount, 1);
  assert.equal(result.boqRows[0].quantity, 2.5);
});

test("keeps different sizes and descriptions in separate BOQ rows", () => {
  const result = buildModelDerivativeResult(
    [
      {
        objectid: 30,
        externalId: "door-900",
        properties: {
          Identity: { Category: "Doors", Description: "Cửa chống cháy EI60" },
          Constraints: { Level: "Tầng 05" },
          Dimensions: { Width: "900 mm", Height: "2100 mm" },
        },
      },
      {
        objectid: 31,
        externalId: "door-1200",
        properties: {
          Identity: { Category: "Doors", Description: "Cửa chống cháy EI60" },
          Constraints: { Level: "Tầng 05" },
          Dimensions: { Width: "1200 mm", Height: "2100 mm" },
        },
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "Kiến trúc"),
    { sourceModel: "New Construction" },
  );

  assert.equal(result.summary.matchedElementCount, 2);
  assert.equal(result.boqRows.length, 2);
  assert.deepEqual(
    result.boqRows.map((row) => row.dimensions).sort(),
    ["W 1200 mm × H 2100 mm", "W 900 mm × H 2100 mm"].sort(),
  );
  assert.equal(result.boqRows.every((row) => row.level === "Tầng 05"), true);
  assert.equal(
    result.boqRows.every((row) => row.description === "Cửa chống cháy EI60"),
    true,
  );
});

test("keeps identical geometry in separate rows when Revit Type differs", () => {
  const result = buildModelDerivativeResult(
    [
      {
        objectid: 32,
        externalId: "door-a",
        properties: {
          Identity: { Category: "Doors", Type: "D01 - 900x2100" },
          Constraints: { Level: "Tầng 01" },
          Dimensions: { Width: "900 mm", Height: "2100 mm" },
        },
      },
      {
        objectid: 33,
        externalId: "door-b",
        properties: {
          Identity: { Category: "Doors", Type: "D02 - 900x2100" },
          Constraints: { Level: "Tầng 01" },
          Dimensions: { Width: "900 mm", Height: "2100 mm" },
        },
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "Kiến trúc"),
    { sourceModel: "New Construction" },
  );

  assert.equal(result.boqRows.length, 2);
  assert.deepEqual(
    result.boqRows.map((row) => row.elementType).sort(),
    ["D01 - 900x2100", "D02 - 900x2100"],
  );
});

test("maps HVAC, plumbing, fire protection and electrical categories in MEP scope", () => {
  const result = buildModelDerivativeResult(
    [
      {
        objectid: 10,
        properties: {
          __category__: "Ducts",
          Dimensions: { "Surface Area": "12 m²" },
        },
      },
      {
        objectid: 11,
        properties: { Identity: { "Revit Category": "Lighting Fixtures" } },
      },
      {
        objectid: 12,
        properties: { Identity: { "Category Name": "Sprinklers" } },
      },
      {
        objectid: 13,
        properties: {
          Identity: { BuiltInCategory: "Pipes" },
          Dimensions: { Length: "8.25 m" },
        },
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "MEP"),
    { sourceModel: "New Construction" },
  );

  assert.equal(result.summary.elementCount, 4);
  assert.deepEqual(
    result.boqRows.map((row) => row.workCode).sort(),
    ["MEP-CS-007", "MEP-OG-001", "MEP-ON-002", "PCCC-SP-001"].sort(),
  );
});

test("uses Revit System parameters to replace a generic Category fallback", () => {
  const result = buildModelDerivativeResult(
    [
      {
        objectid: 40,
        properties: {
          Identity: { Category: "Ducts", Type: "Rectangular Duct" },
          Mechanical: {
            "System Abbreviation": "SAD",
            "System Type": "Supply Air",
          },
          Dimensions: { "Surface Area": "12.5 m²" },
        },
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "MEP"),
    { sourceModel: "MEPF" },
  );

  assert.equal(result.boqRows.length, 1);
  assert.equal(result.boqRows[0].workCode, "MEP-OG-SAD");
  assert.equal(result.boqRows[0].systemCode, "SAD");
  assert.equal(result.boqRows[0].systemName, "Hệ ống gió cấp");
  assert.equal(result.boqRows[0].quantity, 12.5);
});

test("separates shared Pipe Category by System Classification and retains fallback", () => {
  const result = buildModelDerivativeResult(
    [
      {
        objectid: 41,
        properties: {
          Identity: { Category: "Pipes", Type: "PPR DN50" },
          Mechanical: { "System Classification": "Domestic Cold Water" },
          Dimensions: { Length: "8 m" },
        },
      },
      {
        objectid: 42,
        properties: {
          Identity: { Category: "Pipes", Type: "uPVC DN100" },
          Mechanical: { "System Name": "BWS - Black Sewage" },
          Dimensions: { Length: "5 m" },
        },
      },
      {
        objectid: 43,
        properties: {
          Identity: { Category: "Pipes", Type: "Unclassified DN25" },
          Dimensions: { Length: "3 m" },
        },
      },
    ],
    filterRulesByModelDiscipline(extractionRules, "MEP"),
    { sourceModel: "MEPF" },
  );

  assert.deepEqual(
    result.boqRows.map((row) => row.workCode).sort(),
    ["MEP-ON-BWS", "MEP-ON-CWS", "MEP-ON-002"].sort(),
  );
  assert.equal(
    result.boqRows.find((row) => row.workCode === "MEP-ON-CWS")?.quantity,
    8,
  );
  assert.equal(
    result.boqRows.find((row) => row.workCode === "MEP-ON-BWS")?.quantity,
    5,
  );
});

test("prefers a System AND Material rule over the System-only MEPF rule", () => {
  const mepRules = filterRulesByModelDiscipline(extractionRules, "MEP");
  const materialRule = {
    category: "OST_PipeCurves",
    familyPattern: null,
    typePattern: null,
    systemCode: "CWS",
    systemName: "Hệ cấp nước lạnh sinh hoạt · PPR",
    matchParameterNames: `${SYSTEM_PARAMETER_ALIASES.join("|")} && ${MATERIAL_PARAMETER_ALIASES.join("|")}`,
    matchParameterValues: "CWS|Domestic Cold Water && PPR|PP-R",
    parameterName: "CURVE_ELEM_LENGTH",
    workCode: "MEP-ON-CWS-PPR",
    normCode: "BB.50000",
    workName: "Ống PPR cấp nước lạnh",
    discipline: "Cấp thoát nước",
    formula: "value",
    unit: "m",
    factor: 1,
    priority: 1,
    enabled: true,
  };
  const result = buildModelDerivativeResult(
    [
      {
        objectid: 51,
        externalId: "unique-ppr-51",
        properties: {
          Identity: { Category: "Pipes", Type: "PPR DN50" },
          Mechanical: {
            "System Classification": "Domestic Cold Water",
            Material: "PPR",
            "Pipe Schedule": "PN20",
          },
          Dimensions: { Length: "8 m" },
        },
      },
      {
        objectid: 52,
        properties: {
          Identity: { Category: "Pipes", Type: "Copper DN50" },
          Mechanical: {
            "System Classification": "Domestic Cold Water",
            Material: "Copper",
          },
          Dimensions: { Length: "4 m" },
        },
      },
    ],
    [...mepRules, materialRule],
    { sourceModel: "MEPF" },
  );

  assert.deepEqual(
    result.boqRows.map((row) => row.workCode).sort(),
    ["MEP-ON-CWS", "MEP-ON-CWS-PPR"],
  );
  const ppr = result.boqRows.find((row) => row.workCode === "MEP-ON-CWS-PPR");
  assert.equal(ppr.material, "PPR");
  assert.equal(ppr.scheduleType, "PN20");
  assert.deepEqual(ppr.elementIds, ["51"]);
  assert.deepEqual(ppr.externalIds, ["unique-ppr-51"]);
});

test("returns detected unmapped categories for diagnostics", () => {
  const result = buildModelDerivativeResult(
    [
      {
        objectid: 20,
        properties: { Identity: { Category: "Generic Models" } },
      },
    ],
    extractionRules,
    { sourceModel: "New Construction" },
  );

  assert.equal(result.summary.elementCount, 0);
  assert.deepEqual(result.categoryDiagnostics, [
    { category: "Generic Models", count: 1 },
  ]);
});
