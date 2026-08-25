export const MAPPING_RULE_SHEET_NAME = "Quy tắc ánh xạ";

export type MappingRuleExportInput = {
  category: string;
  categoryKey: string;
  discipline: string;
  systemCode?: string | null;
  systemName?: string | null;
  matchParameterNames?: string | null;
  matchParameterValues?: string | null;
  familyPattern?: string | null;
  typePattern?: string | null;
  code: string;
  normCode: string;
  workItem: string;
  source: string;
  formula: string;
  formulaMode: string;
  unit: string;
  priority: number;
};

export type TechnicalSystemExportInput = {
  code: string;
  name: string;
  englishName?: string;
  discipline: string;
  kind: string;
  rgb: string;
  normGroup: string;
  matchValues: string[];
};

export function mappingRulesToExcelRows(rules: MappingRuleExportInput[]) {
  return rules.map((rule, index) => ({
    STT: index + 1,
    "Revit Category": rule.category,
    "Revit Category Key": rule.categoryKey,
    "Bộ môn": rule.discipline,
    "Mã hệ thống": rule.systemCode || "",
    "Tên hệ thống": rule.systemName || "",
    "Parameter điều kiện": rule.matchParameterNames || "",
    "Giá trị điều kiện": rule.matchParameterValues || "",
    "Family Pattern": rule.familyPattern || "",
    "Type Pattern": rule.typePattern || "",
    "Mã công tác BIM": rule.code,
    "Mã định mức/nhóm": rule.normCode || "Chưa xác định",
    "Tên công tác": rule.workItem,
    "Parameter khối lượng": rule.source,
    "Công thức QS": rule.formula,
    "Công thức hệ thống": rule.formulaMode,
    "ĐVT": rule.unit,
    "Mức ưu tiên": rule.priority,
  }));
}

export function technicalSystemsToExcelRows(
  systems: TechnicalSystemExportInput[],
) {
  return systems.map((system, index) => ({
    STT: index + 1,
    "Mã hệ thống": system.code,
    "Tên hệ thống": system.name,
    "Tên tiếng Anh": system.englishName || "",
    "Bộ môn": system.discipline,
    "Nhóm hệ": system.kind,
    "Màu RGB": system.rgb,
    "Mã định mức/nhóm": system.normGroup,
    "Giá trị nhận diện": system.matchValues.join(" | "),
  }));
}

function fileToken(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || "Tat_ca_bo_mon";
}

export function mappingRulesExcelFileName(scope: string, now = new Date()) {
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return `BIM_BOQ_Quy_tac_anh_xa_QS_${fileToken(scope)}_${date}.xlsx`;
}

export function formulaModeFromText(value: string) {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (
    normalized.includes("rebar") ||
    normalized.includes("thep") ||
    normalized.includes("rebar_weight_ton")
  ) {
    return "rebar_weight_ton";
  }
  if (normalized.includes("count") || normalized.includes("dem")) return "count";
  return "value";
}

function cellText(
  row: Record<string, unknown>,
  ...keys: string[]
): string {
  for (const key of keys) {
    const direct = row[key];
    if (direct != null && String(direct).trim()) return String(direct).trim();
    const match = Object.entries(row).find(
      ([candidate]) => candidate.trim().toLocaleLowerCase("vi") === key.toLocaleLowerCase("vi"),
    );
    if (match && match[1] != null && String(match[1]).trim()) {
      return String(match[1]).trim();
    }
  }
  return "";
}

function emptyToNull(value: string) {
  return value ? value : null;
}

function importedNormCode(value: string) {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();
  if (!value || normalized === "chua xac dinh" || normalized === "cho pdf") {
    return "";
  }
  return value;
}

function resolveCategory(label: string, key: string) {
  const categoryKey = key || (label.startsWith("OST_") ? label : "");
  const category = label || categoryKey;
  return { category, categoryKey: categoryKey || category };
}

function parsePriority(value: string, fallback: number) {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export type MappingRuleParseResult = {
  rules: MappingRuleExportInput[];
  errors: string[];
  skipped: number;
};

export function parseMappingRuleExcelRows(
  rows: Array<Record<string, unknown>>,
): MappingRuleParseResult {
  const rules: MappingRuleExportInput[] = [];
  const errors: string[] = [];
  let skipped = 0;
  const seenCodes = new Map<string, number>();

  rows.forEach((row, index) => {
    const line = index + 2;
    const code = cellText(row, "Mã công tác BIM");
    const workItem = cellText(row, "Tên công tác");
    const source = cellText(row, "Parameter khối lượng");
    const formula = cellText(row, "Công thức QS");
    const formulaModeRaw = cellText(row, "Công thức hệ thống");
    const unit = cellText(row, "ĐVT", "Đơn vị");
    const discipline = cellText(row, "Bộ môn");
    const categoryLabel = cellText(row, "Revit Category");
    const categoryKeyRaw = cellText(row, "Revit Category Key");
    const matchParameterNames = cellText(row, "Parameter điều kiện");
    const matchParameterValues = cellText(row, "Giá trị điều kiện");

    const hasAnyValue = Object.values(row).some(
      (value) => value != null && String(value).trim() !== "",
    );
    if (!hasAnyValue) {
      skipped += 1;
      return;
    }

    if (
      !code ||
      !workItem ||
      !source ||
      (!formula && !formulaModeRaw) ||
      !unit ||
      !discipline ||
      (!categoryLabel && !categoryKeyRaw)
    ) {
      errors.push(
        `Dòng ${line}: thiếu Category, mã công tác, tên công tác, parameter khối lượng, công thức, ĐVT hoặc bộ môn.`,
      );
      return;
    }

    if (Boolean(matchParameterNames) !== Boolean(matchParameterValues)) {
      errors.push(
        `Dòng ${line} (${code}): quy tắc hệ thống phải có đủ Parameter nhận diện và giá trị nhận diện.`,
      );
      return;
    }

    const { category, categoryKey } = resolveCategory(
      categoryLabel,
      categoryKeyRaw,
    );
    const formulaMode = formulaModeRaw || formulaModeFromText(formula);
    const rule: MappingRuleExportInput = {
      category,
      categoryKey,
      discipline,
      systemCode: emptyToNull(cellText(row, "Mã hệ thống").toUpperCase()),
      systemName: emptyToNull(cellText(row, "Tên hệ thống")),
      matchParameterNames: emptyToNull(matchParameterNames),
      matchParameterValues: emptyToNull(matchParameterValues),
      familyPattern: emptyToNull(cellText(row, "Family Pattern")),
      typePattern: emptyToNull(cellText(row, "Type Pattern")),
      code,
      normCode: importedNormCode(cellText(row, "Mã định mức/nhóm")),
      workItem,
      source,
      formula: formula || formulaMode,
      formulaMode,
      unit,
      priority: parsePriority(cellText(row, "Mức ưu tiên"), 100 + index),
    };

    const previousIndex = seenCodes.get(code);
    if (previousIndex != null) {
      rules[previousIndex] = rule;
      errors.push(
        `Dòng ${line}: mã ${code} bị trùng, giữ bản cuối cùng trong file.`,
      );
      return;
    }

    seenCodes.set(code, rules.length);
    rules.push(rule);
  });

  return { rules, errors, skipped };
}

export function mergeImportedMappingRules<T extends { code: string }>(
  existing: readonly T[],
  imported: MappingRuleExportInput[],
  toRule: (current: T | undefined, incoming: MappingRuleExportInput) => T,
) {
  const rules = [...existing];
  const indexByCode = new Map(rules.map((rule, index) => [rule.code, index]));
  let added = 0;
  let updated = 0;

  for (const incoming of imported) {
    const index = indexByCode.get(incoming.code);
    if (index == null) {
      rules.push(toRule(undefined, incoming));
      indexByCode.set(incoming.code, rules.length - 1);
      added += 1;
      continue;
    }
    rules[index] = toRule(rules[index], incoming);
    updated += 1;
  }

  return { rules, added, updated };
}
