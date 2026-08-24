import assert from "node:assert/strict";
import test from "node:test";

import {
  filterBoqRows,
  matchesBoqFilter,
} from "../lib/boq-filtering.ts";

const rows = [
  {
    id: 1,
    source: "Doors",
    code: "KT-CC-006",
    normCode: "AH.30000 / AI.63100",
    workItem: "Cửa đi",
    level: "TẦNG 1",
    elementType: "M_Door-Passage-Single-Flush",
    dimensions: "W 900 mm × H 2200 mm",
    description: "Cửa gỗ phòng ngủ",
    discipline: "Kiến trúc",
    unit: "cái",
    status: "Cần xác nhận thông số",
  },
  {
    id: 2,
    source: "Railings",
    code: "KT-LC-010",
    workItem: "Lan can và tay vịn",
    level: "",
    elementType: "Rectangular - 50x50mm",
    description: "Lan can tạm không lấy khối lượng",
    discipline: "Kiến trúc",
    unit: "m",
    status: "Cần xác nhận thông số",
  },
  {
    id: 3,
    source: "Structural Columns",
    code: "CT-BT-003",
    workItem: "Bê tông cột kết cấu",
    level: "Tầng 02",
    elementType: "Cột 400x400",
    description: "Cột bê tông cốt thép",
    discipline: "Kết cấu",
    unit: "m³",
    status: "Đã ánh xạ",
  },
];

test("matches Vietnamese text without case or accent sensitivity", () => {
  assert.equal(
    matchesBoqFilter(rows[0], {
      id: "1",
      action: "include",
      field: "description",
      operator: "contains",
      value: "CUA GO",
    }),
    true,
  );
});

test("excludes a row when any exclude condition matches", () => {
  const filtered = filterBoqRows(rows, [
    {
      id: "1",
      action: "exclude",
      field: "description",
      operator: "contains",
      value: "không lấy khối lượng",
    },
    {
      id: "2",
      action: "exclude",
      field: "source",
      operator: "equals",
      value: "Doors",
    },
  ]);
  assert.deepEqual(filtered.map((row) => row.id), [3]);
});

test("combines include conditions and supports empty Level filtering", () => {
  const architectureRows = filterBoqRows(rows, [
    {
      id: "1",
      action: "include",
      field: "discipline",
      operator: "equals",
      value: "Kiến trúc",
    },
    {
      id: "2",
      action: "include",
      field: "level",
      operator: "is-not-empty",
      value: "",
    },
  ]);
  assert.deepEqual(architectureRows.map((row) => row.id), [1]);
});

test("filters mapped MEP rows by system code and system name", () => {
  const systemRow = {
    ...rows[0],
    source: "Ducts",
    systemCode: "SAD",
    systemName: "Hệ ống gió cấp",
  };
  assert.equal(
    matchesBoqFilter(systemRow, {
      id: "system-code",
      action: "include",
      field: "systemCode",
      operator: "equals",
      value: "sad",
    }),
    true,
  );
  assert.equal(
    matchesBoqFilter(systemRow, {
      id: "system-name",
      action: "include",
      field: "systemName",
      operator: "contains",
      value: "ong gio cap",
    }),
    true,
  );
});

test("filters MEPF rows by source System, Material, Schedule and Element ID", () => {
  const mepRow = {
    ...rows[0],
    source: "Pipes",
    sourceSystem: "Domestic Cold Water",
    scheduleType: "PN20",
    material: "PPR",
    elementIds: ["606069", "606070"],
  };
  for (const [field, value] of [
    ["sourceSystem", "cold water"],
    ["scheduleType", "pn20"],
    ["material", "ppr"],
    ["elementIds", "606070"],
  ]) {
    assert.equal(
      matchesBoqFilter(mepRow, {
        id: String(field),
        action: "include",
        field,
        operator: "contains",
        value,
      }),
      true,
    );
  }
});
