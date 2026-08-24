import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_QS_RULES } from "../lib/default-qs-rules.ts";
import {
  AEC_PAGE_LIMIT,
  AEC_ELEMENT_PAGE_LIMIT,
  AEC_MEP_ELEMENT_PAGE_LIMIT,
  AEC_QUERIES_PER_TICK,
  aecCategoryFilter,
  aecElementToModelDerivativeProperty,
  aecPagination,
  aecElementPageLimit,
  aecRulesForCategory,
  buildAecPageResult,
  mergeAecBoqResults,
  isTransientAecDataModelError,
} from "../lib/forma.ts";
import { filterRulesByModelDiscipline } from "../lib/rule-scope.ts";

const extractionRules = DEFAULT_QS_RULES.map((rule) => ({
  ...rule,
  enabled: true,
}));

function aecProperty(name, value, displayValue = value, unit = null) {
  return {
    name,
    value,
    displayValue,
    definition: unit ? { units: { name: unit } } : null,
  };
}

test("keeps AEC pagination below Autodesk's rejected boundary", () => {
  assert.equal(AEC_PAGE_LIMIT, 99);
  assert.equal(AEC_ELEMENT_PAGE_LIMIT, 60);
  assert.equal(AEC_MEP_ELEMENT_PAGE_LIMIT, 25);
  assert.equal(AEC_QUERIES_PER_TICK, 1);
  assert.deepEqual(aecPagination(), { limit: 99 });
  assert.deepEqual(aecPagination("next-page"), {
    limit: 99,
    cursor: "next-page",
  });
  assert.deepEqual(aecPagination("mep-page", 25), {
    limit: 25,
    cursor: "mep-page",
  });
  assert.deepEqual(aecPagination(null, 500), { limit: 99 });
  assert.equal(aecElementPageLimit("MEP"), 25);
  assert.equal(aecElementPageLimit("Kiến trúc"), 60);
});

test("retries only transient AEC gateway failures", () => {
  assert.equal(
    isTransientAecDataModelError(new Error("AEC Data Model HTTP 504")),
    true,
  );
  assert.equal(
    isTransientAecDataModelError({
      code: "AEC_UPSTREAM_UNAVAILABLE",
      status: 503,
    }),
    true,
  );
  assert.equal(
    isTransientAecDataModelError({
      code: "AEC_GRAPHQL_FAILED",
      status: 422,
      message: "Invalid filter",
    }),
    false,
  );
});

test("limits MEPF evaluation to rules for the queried AEC Category", () => {
  const mepRules = filterRulesByModelDiscipline(extractionRules, "MEP");
  const pipeRules = aecRulesForCategory(mepRules, "Pipes");

  assert.ok(pipeRules.length > 0);
  assert.ok(pipeRules.length < mepRules.length);
  assert.ok(pipeRules.every((rule) => rule.category === "OST_PipeCurves"));
});

test("builds an AEC category/instance filter without querying unrelated data", () => {
  assert.equal(
    aecCategoryFilter("Structural Columns"),
    "property.name.category=='Structural Columns' and 'property.name.Element Context'==Instance",
  );
  assert.equal(
    aecCategoryFilter("Doors"),
    "property.name.category==Doors and 'property.name.Element Context'==Instance",
  );
});

test("reads Door Level and Type from AEC references", () => {
  const property = aecElementToModelDerivativeProperty(
    {
      id: "door-aec-1",
      name: "Door instance",
      properties: {
        results: [
          aecProperty("Width", 900, "900 mm", "mm"),
          aecProperty("Height", 2200, "2200 mm", "mm"),
          aecProperty("Description", "Cửa đi chống cháy"),
        ],
      },
      references: {
        results: [
          {
            name: "Level",
            value: {
              properties: {
                results: [aecProperty("Element Name", "TẦNG 05")],
              },
            },
          },
          {
            name: "Type",
            value: { name: "D-0900x2200", properties: { results: [] } },
          },
          {
            name: "Family",
            value: { name: "OneCAD Door", properties: { results: [] } },
          },
        ],
      },
    },
    "Doors",
  );
  const result = buildAecPageResult(
    [property],
    filterRulesByModelDiscipline(extractionRules, "Kiến trúc"),
    "Architecture.rvt",
    "2025",
    12,
  );

  assert.equal(result.engine, "Autodesk Forma AEC Data Model");
  assert.equal(result.summary.matchedElementCount, 1);
  assert.equal(result.summary.aecPointValue, 12);
  assert.equal(result.boqRows[0].sourceCategory, "Doors");
  assert.equal(result.boqRows[0].level, "TẦNG 05");
  assert.equal(result.boqRows[0].elementType, "D-0900x2200");
  assert.equal(result.boqRows[0].dimensions, "W 900 mm × H 2200 mm");
  assert.equal(result.boqRows[0].description, "Cửa đi chống cháy");
});

test("merges paginated AEC quantities and point usage", () => {
  const rules = filterRulesByModelDiscipline(extractionRules, "Kết cấu");
  const makeColumn = (id, volume) =>
    aecElementToModelDerivativeProperty(
      {
        id,
        name: "Structural Column",
        properties: {
          results: [aecProperty("Volume", volume, `${volume} m³`, "m³")],
        },
        references: {
          results: [
            { name: "Level", value: { name: "Tầng 02", properties: { results: [] } } },
            { name: "Type", value: { name: "C-400x600", properties: { results: [] } } },
          ],
        },
      },
      "Structural Columns",
    );
  const first = buildAecPageResult(
    [makeColumn("column-1", 1.25)],
    rules,
    "Structure.rvt",
    "2025",
    8,
  );
  const second = buildAecPageResult(
    [makeColumn("column-2", 2.5)],
    rules,
    "Structure.rvt",
    "2025",
    9,
  );
  const merged = mergeAecBoqResults(first, second);

  assert.equal(merged.summary.sourceElementCount, 2);
  assert.equal(merged.summary.aecPointValue, 17);
  assert.equal(merged.boqRows.length, 1);
  assert.equal(merged.boqRows[0].quantity, 3.75);
  assert.equal(merged.boqRows[0].elementCount, 2);
});

test("retains Revit Element ID and MEPF System, Schedule and Material", () => {
  const property = aecElementToModelDerivativeProperty(
    {
      id: "aec-global-pipe-1",
      alternativeIdentifiers: { externalElementId: "606069" },
      name: "Pipe instance",
      properties: {
        results: [
          aecProperty("System Classification", "Domestic Cold Water"),
          aecProperty("Pipe Schedule", "PN20"),
          aecProperty("Material", "PPR"),
          aecProperty("Length", 5, "5 m", "m"),
        ],
      },
      references: {
        results: [
          { name: "Type", value: { name: "PPR DN50", properties: { results: [] } } },
          { name: "Level", value: { name: "Tầng 03", properties: { results: [] } } },
        ],
      },
    },
    "Pipes",
  );
  const result = buildAecPageResult(
    [property],
    filterRulesByModelDiscipline(extractionRules, "MEP"),
    "MEPF.rvt",
    "2025",
    6,
  );
  const row = result.boqRows[0];

  assert.equal(row.workCode, "MEP-ON-CWS");
  assert.equal(row.sourceSystem, "Domestic Cold Water");
  assert.equal(row.scheduleType, "PN20");
  assert.equal(row.material, "PPR");
  assert.deepEqual(row.elementIds, ["606069"]);
  assert.deepEqual(row.externalIds, ["aec-global-pipe-1"]);
});
