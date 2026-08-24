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
