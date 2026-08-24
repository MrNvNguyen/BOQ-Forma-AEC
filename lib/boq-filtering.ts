export type BoqFilterAction = "include" | "exclude";

export type BoqFilterField =
  | "source"
  | "systemCode"
  | "systemName"
  | "sourceSystem"
  | "scheduleType"
  | "material"
  | "elementIds"
  | "code"
  | "normCode"
  | "workItem"
  | "level"
  | "zone"
  | "elementType"
  | "dimensions"
  | "description"
  | "discipline"
  | "unit"
  | "status";

export type BoqFilterOperator =
  | "contains"
  | "equals"
  | "starts-with"
  | "is-empty"
  | "is-not-empty";

export type BoqFilterRule = {
  id: string;
  action: BoqFilterAction;
  field: BoqFilterField;
  operator: BoqFilterOperator;
  value: string;
};

export type FilterableBoqRow = {
  source: string;
  systemCode?: string;
  systemName?: string;
  sourceSystem?: string;
  scheduleType?: string;
  material?: string;
  elementIds?: string[];
  code: string;
  normCode?: string;
  workItem: string;
  level?: string;
  zone?: string;
  elementType?: string;
  dimensions?: string;
  description?: string;
  discipline: string;
  unit: string;
  status: string;
};

export const BOQ_FILTER_FIELD_LABELS: Record<BoqFilterField, string> = {
  source: "Category nguồn",
  systemCode: "Mã hệ thống",
  systemName: "Tên hệ thống",
  sourceSystem: "System nguồn Revit",
  scheduleType: "Schedule / Type MEPF",
  material: "Vật liệu MEPF",
  elementIds: "Element ID",
  code: "Mã BIM",
  normCode: "Mã định mức/nhóm",
  workItem: "Tên công tác",
  level: "Tầng / Level",
  zone: "Zone",
  elementType: "Type cấu kiện",
  dimensions: "Kích thước",
  description: "Description / Mô tả",
  discipline: "Bộ môn",
  unit: "Đơn vị tính",
  status: "Trạng thái",
};

export const BOQ_FILTER_OPERATOR_LABELS: Record<BoqFilterOperator, string> = {
  contains: "Có chứa",
  equals: "Bằng chính xác",
  "starts-with": "Bắt đầu bằng",
  "is-empty": "Chưa có dữ liệu",
  "is-not-empty": "Có dữ liệu",
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("vi")
    .trim();
}

export function boqFilterFieldValue(
  row: FilterableBoqRow,
  field: BoqFilterField,
) {
  const value = row[field];
  return Array.isArray(value)
    ? value.join(" | ").trim()
    : String(value ?? "").trim();
}

export function matchesBoqFilter(
  row: FilterableBoqRow,
  filter: BoqFilterRule,
) {
  const rawValue = boqFilterFieldValue(row, filter.field);
  if (filter.operator === "is-empty") return !rawValue;
  if (filter.operator === "is-not-empty") return Boolean(rawValue);

  const actual = normalize(rawValue);
  const expected = normalize(filter.value);
  if (!expected) return false;
  if (filter.operator === "equals") return actual === expected;
  if (filter.operator === "starts-with") return actual.startsWith(expected);
  return actual.includes(expected);
}

/**
 * Include rules are combined as AND conditions. Exclude rules remove a row as
 * soon as any one of them matches. Filtering happens before BOQ grouping so
 * excluded source elements do not contribute to totals or Excel exports.
 */
export function filterBoqRows<T extends FilterableBoqRow>(
  rows: readonly T[],
  filters: readonly BoqFilterRule[],
): T[] {
  if (!filters.length) return [...rows];
  const includeRules = filters.filter((filter) => filter.action === "include");
  const excludeRules = filters.filter((filter) => filter.action === "exclude");
  return rows.filter(
    (row) =>
      includeRules.every((filter) => matchesBoqFilter(row, filter)) &&
      !excludeRules.some((filter) => matchesBoqFilter(row, filter)),
  );
}
