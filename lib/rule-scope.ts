export type ModelDiscipline = "Kiến trúc" | "Kết cấu" | "MEP";

const SCOPE_SEPARATOR = "::discipline=";

export function isModelDiscipline(value: string): value is ModelDiscipline {
  return ["Kiến trúc", "Kết cấu", "MEP"].includes(value);
}

export function encodeRuleScope(
  ruleSet: string,
  discipline?: ModelDiscipline | null,
) {
  return discipline ? `${ruleSet}${SCOPE_SEPARATOR}${discipline}` : ruleSet;
}

export function parseRuleScope(value: string) {
  const index = value.lastIndexOf(SCOPE_SEPARATOR);
  if (index < 0) return { ruleSet: value, discipline: null };
  const discipline = value.slice(index + SCOPE_SEPARATOR.length);
  return {
    ruleSet: value.slice(0, index),
    discipline: isModelDiscipline(discipline) ? discipline : null,
  };
}

export function filterRulesByModelDiscipline<T extends { discipline: string }>(
  rules: T[],
  discipline: ModelDiscipline | null,
) {
  if (!discipline) return rules;
  if (discipline === "MEP") {
    return rules.filter((rule) =>
      ["MEP", "HVAC", "Điện", "Cấp thoát nước", "PCCC"].includes(
        rule.discipline,
      ),
    );
  }
  return rules.filter((rule) => rule.discipline === discipline);
}
