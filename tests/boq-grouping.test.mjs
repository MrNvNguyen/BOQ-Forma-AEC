import assert from "node:assert/strict";
import test from "node:test";

import { groupBoqRows } from "../lib/boq-grouping.ts";

const rows = [
  {
    id: 1,
    code: "CT-BT-003",
    normCode: "AF.32200",
    workItem: "Bê tông cột kết cấu",
    discipline: "Kết cấu",
    unit: "m³",
    quantity: 1,
    elementCount: 1,
    source: "Structural Columns",
    status: "Đã ánh xạ",
    level: "Tầng 01",
    elementType: "Cột 300x300",
    dimensions: "W 300 mm × H 300 mm",
    description: "Cột vuông",
  },
  {
    id: 2,
    code: "CT-BT-003",
    normCode: "AF.32200",
    workItem: "Bê tông cột kết cấu",
    discipline: "Kết cấu",
    unit: "m³",
    quantity: 2,
    elementCount: 2,
    source: "Structural Columns",
    status: "Cần xác nhận thông số",
    level: "Tầng 01",
    elementType: "Cột 400x400",
    dimensions: "W 400 mm × H 400 mm",
    description: "Cột vuông",
  },
  {
    id: 3,
    code: "CT-BT-003",
    normCode: "AF.32200",
    workItem: "Bê tông cột kết cấu",
    discipline: "Kết cấu",
    unit: "m³",
    quantity: 3,
    elementCount: 3,
    source: "Structural Columns",
    status: "Đã ánh xạ",
    level: "Tầng 02",
    elementType: "Cột 300x300",
    dimensions: "W 300 mm × H 300 mm",
    description: "Cột vuông",
  },
];

test("groups BOQ totals by Level", () => {
  const grouped = groupBoqRows(rows, "level");
  assert.equal(grouped.length, 2);
  assert.deepEqual(
    grouped.map((row) => [row.level, row.quantity, row.elementCount]),
    [
      ["Tầng 01", 3, 3],
      ["Tầng 02", 3, 3],
    ],
  );
  assert.equal(grouped[0].elementType, "Nhiều Type");
  assert.equal(grouped[0].status, "Cần xác nhận thông số");
});

test("groups BOQ totals by Revit Type", () => {
  const grouped = groupBoqRows(rows, "type");
  assert.equal(grouped.length, 2);
  const column300 = grouped.find((row) => row.elementType === "Cột 300x300");
  assert.equal(column300.quantity, 4);
  assert.equal(column300.elementCount, 4);
  assert.equal(column300.level, "Nhiều tầng");
});

test("groups BOQ totals by Level and Type together", () => {
  const grouped = groupBoqRows(rows, "level-type");
  assert.equal(grouped.length, 3);
  assert.equal(
    grouped.find(
      (row) => row.level === "Tầng 01" && row.elementType === "Cột 400x400",
    ).quantity,
    2,
  );
});

test("keeps detailed rows or combines everything by work code", () => {
  assert.equal(groupBoqRows(rows, "detail").length, 3);
  const grouped = groupBoqRows(rows, "code");
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].quantity, 6);
  assert.equal(grouped[0].elementCount, 6);
  assert.equal(grouped[0].level, "Nhiều tầng");
  assert.equal(grouped[0].elementType, "Nhiều Type");
});

test("never merges different MEPF materials and preserves Element IDs", () => {
  const mepRows = [
    {
      id: 1,
      code: "MEP-ON-CWS",
      normCode: "BB.50000",
      workItem: "Ống cấp nước lạnh",
      discipline: "Cấp thoát nước",
      unit: "m",
      quantity: 5,
      elementCount: 1,
      source: "Pipes",
      systemCode: "CWS",
      sourceSystem: "Domestic Cold Water",
      scheduleType: "PN20",
      material: "PPR",
      elementIds: ["101"],
      externalIds: ["unique-101"],
      status: "Đã ánh xạ",
    },
    {
      id: 2,
      code: "MEP-ON-CWS",
      normCode: "BB.50000",
      workItem: "Ống cấp nước lạnh",
      discipline: "Cấp thoát nước",
      unit: "m",
      quantity: 7,
      elementCount: 1,
      source: "Pipes",
      systemCode: "CWS",
      sourceSystem: "Domestic Cold Water",
      scheduleType: "PN20",
      material: "PPR",
      elementIds: ["102"],
      externalIds: ["unique-102"],
      status: "Đã ánh xạ",
    },
    {
      id: 3,
      code: "MEP-ON-CWS",
      normCode: "BB.40000",
      workItem: "Ống cấp nước lạnh",
      discipline: "Cấp thoát nước",
      unit: "m",
      quantity: 3,
      elementCount: 1,
      source: "Pipes",
      systemCode: "CWS",
      sourceSystem: "Domestic Cold Water",
      scheduleType: "Type L",
      material: "Copper",
      elementIds: ["103"],
      externalIds: ["unique-103"],
      status: "Đã ánh xạ",
    },
  ];
  const grouped = groupBoqRows(mepRows, "code");

  assert.equal(grouped.length, 2);
  const ppr = grouped.find((row) => row.material === "PPR");
  assert.equal(ppr.quantity, 12);
  assert.deepEqual(ppr.elementIds, ["101", "102"]);
  assert.deepEqual(ppr.externalIds, ["unique-101", "unique-102"]);
});
