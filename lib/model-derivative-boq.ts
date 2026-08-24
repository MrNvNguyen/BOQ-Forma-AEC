import { CATEGORY_LABELS } from "./default-qs-rules.ts";
import {
  ELEMENT_ID_PARAMETER_ALIASES,
  MATERIAL_PARAMETER_ALIASES,
  MEPF_DISCIPLINES,
  SCHEDULE_TYPE_PARAMETER_ALIASES,
  SYSTEM_PARAMETER_ALIASES,
} from "./technical-systems.ts";

export type ApsExtractionRule = {
  id?: string;
  category: string;
  familyPattern?: string | null;
  typePattern?: string | null;
  systemCode?: string | null;
  systemName?: string | null;
  matchParameterNames?: string | null;
  matchParameterValues?: string | null;
  parameterName: string;
  workCode: string;
  normCode?: string | null;
  workName: string;
  discipline: string;
  formula: string;
  unit: string;
  factor: number;
  priority?: number;
  enabled?: boolean;
};

export type ModelDerivativeProperty = {
  objectid: number;
  name?: string;
  externalId?: string;
  properties?: Record<string, unknown>;
};

export type ModelDerivativeObjectTreeNode = {
  objectid: number;
  name?: string;
  objects?: ModelDerivativeObjectTreeNode[];
};

type FlatProperty = {
  path: string;
  fullKey: string;
  leafKey: string;
  value: string | number | boolean;
};

type AggregateRow = {
  workCode: string;
  normCode: string | null;
  workName: string;
  discipline: string;
  unit: string;
  quantity: number;
  elementCount: number;
  sourceCategory: string;
  systemCode: string;
  systemName: string;
  sourceSystem: string;
  scheduleType: string;
  material: string;
  level: string;
  zone: string;
  elementType: string;
  dimensions: string;
  dimensionParameters: DimensionParameters;
  description: string;
  elementIds: string[];
  externalIds: string[];
  needsReview: boolean;
};

type DimensionParameters = {
  size: string;
  width: string;
  height: string;
  depth: string;
  diameter: string;
  thickness: string;
  length: string;
};

const CATEGORY_EXTRA_ALIASES: Record<string, string[]> = {
  OST_StructuralFoundation: [
    "Structural Foundations",
    "Structural Foundation",
    "Foundations",
    "Móng kết cấu",
    "Móng",
  ],
  OST_Rebar: ["Structural Rebar", "Rebar", "Rebars", "Cốt thép"],
  OST_Walls: ["Walls", "Wall", "Tường"],
  OST_Floors: ["Floors", "Floor", "Sàn"],
  OST_Ceilings: ["Ceilings", "Ceiling", "Trần"],
  OST_Roofs: ["Roofs", "Roof", "Mái"],
  OST_Doors: ["Doors", "Door", "Cửa đi"],
  OST_Windows: ["Windows", "Window", "Cửa sổ"],
  OST_CurtainWallPanels: ["Curtain Panels", "Curtain Panel"],
  OST_CurtainWallMullions: ["Curtain Wall Mullions", "Mullions", "Mullion"],
  OST_Railings: ["Railings", "Railing", "Stair Railings"],
  OST_Stairs: ["Stairs", "Stair"],
  OST_Ramps: ["Ramps", "Ramp"],
  OST_Rooms: ["Rooms", "Room", "Spaces", "Space"],
  OST_Furniture: ["Furniture"],
  OST_Casework: ["Casework"],
  OST_Planting: ["Planting", "Plants"],
  OST_StructuralColumns: ["Structural Columns", "Structural Column"],
  OST_StructuralFraming: ["Structural Framing", "Structural Frames"],
  OST_AreaRein: ["Structural Area Reinforcement", "Area Reinforcement"],
  OST_FabricReinforcement: [
    "Structural Fabric Reinforcement",
    "Fabric Reinforcement",
  ],
  OST_StructuralConnections: ["Structural Connections", "Structural Connection"],
  OST_StructuralTruss: ["Structural Trusses", "Structural Truss", "Trusses"],
  OST_StructuralStiffener: ["Structural Stiffeners", "Structural Stiffener"],
  OST_DuctCurves: ["Ducts", "Duct", "Ống gió"],
  OST_FlexDuctCurves: ["Flex Ducts", "Flexible Ducts", "Flex Duct"],
  OST_DuctFitting: ["Duct Fittings", "Duct Fitting"],
  OST_DuctAccessory: ["Duct Accessories", "Duct Accessory"],
  OST_DuctTerminal: ["Air Terminals", "Air Terminal", "Duct Terminals"],
  OST_MechanicalEquipment: ["Mechanical Equipment"],
  OST_DuctInsulations: ["Duct Insulations", "Duct Insulation"],
  OST_DuctLinings: ["Duct Linings", "Duct Lining"],
  OST_FabricationDuctwork: ["MEP Fabrication Ductwork", "Fabrication Ductwork"],
  OST_FabricationHangers: ["MEP Fabrication Hangers", "Fabrication Hangers"],
  OST_PipeCurves: ["Pipes", "Pipe", "Ống"],
  OST_FlexPipeCurves: ["Flex Pipes", "Flexible Pipes", "Flex Pipe"],
  OST_PipeFitting: ["Pipe Fittings", "Pipe Fitting"],
  OST_PipeAccessory: ["Pipe Accessories", "Pipe Accessory"],
  OST_PipeInsulations: ["Pipe Insulations", "Pipe Insulation"],
  OST_PlumbingFixtures: ["Plumbing Fixtures", "Plumbing Fixture"],
  OST_FabricationPipework: ["MEP Fabrication Pipework", "Fabrication Pipework"],
  OST_Sprinklers: ["Sprinklers", "Sprinkler"],
  OST_FireAlarmDevices: ["Fire Alarm Devices", "Fire Alarm Device"],
  OST_SpecialityEquipment: ["Specialty Equipment", "Speciality Equipment"],
  OST_Conduit: ["Conduits", "Conduit"],
  OST_ConduitFitting: ["Conduit Fittings", "Conduit Fitting"],
  OST_CableTray: ["Cable Trays", "Cable Tray"],
  OST_CableTrayFitting: ["Cable Tray Fittings", "Cable Tray Fitting"],
  OST_ElectricalEquipment: ["Electrical Equipment"],
  OST_ElectricalFixtures: ["Electrical Fixtures", "Electrical Fixture"],
  OST_LightingFixtures: ["Lighting Fixtures", "Lighting Fixture"],
  OST_LightingDevices: ["Lighting Devices", "Lighting Device"],
  OST_DataDevices: ["Data Devices", "Data Device"],
  OST_CommunicationDevices: ["Communication Devices", "Communication Device"],
  OST_SecurityDevices: ["Security Devices", "Security Device"],
  OST_TelephoneDevices: ["Telephone Devices", "Telephone Device"],
  OST_NurseCallDevices: ["Nurse Call Devices", "Nurse Call Device"],
  OST_Wire: ["Wires", "Wire"],
  OST_FabricationContainment: [
    "MEP Fabrication Containment",
    "Fabrication Containment",
  ],
};

const PARAMETER_ALIASES: Record<string, string[]> = {
  HOST_VOLUME_COMPUTED: [
    "Volume",
    "Computed Volume",
    "Calculated Volume",
    "Net Volume",
    "Gross Volume",
    "Material Volume",
    "Structural Material Volume",
    "Thể tích",
  ],
  REBAR_ELEM_TOTAL_LENGTH: [
    "Total Bar Length",
    "Total Length",
    "Bar Length",
    "Length",
    "Tổng chiều dài",
  ],
  REBAR_VOLUME: ["Rebar Volume", "Reinforcement Volume", "Volume"],
  HOST_AREA_COMPUTED: ["Area", "Host Area", "Net Area", "Diện tích"],
  RBS_CURVE_SURFACE_AREA: ["Surface Area", "Area", "Diện tích bề mặt"],
  CURVE_ELEM_LENGTH: [
    "Length",
    "Curve Length",
    "Total Length",
    "Centerline Length",
    "Chiều dài",
  ],
  ROOM_AREA: ["Area", "Room Area", "Space Area", "Diện tích"],
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function normalizeUnit(value: string) {
  return normalize(value.replace(/²/g, "2").replace(/³/g, "3"));
}

function flattenProperties(
  value: unknown,
  path: string[] = [],
  result: FlatProperty[] = [],
) {
  if (value === null || value === undefined) return result;
  if (["string", "number", "boolean"].includes(typeof value)) {
    result.push({
      path: path.join("."),
      fullKey: normalize(path.join(".")),
      leafKey: normalize(path.at(-1) || ""),
      value: value as string | number | boolean,
    });
    return result;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => flattenProperties(entry, [...path, String(index)], result));
    return result;
  }
  if (typeof value === "object") {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      flattenProperties(entry, [...path, key], result);
    }
  }
  return result;
}

function findProperties(properties: FlatProperty[], aliases: string[]) {
  const normalized = aliases.map(normalize);
  const matches = (property: FlatProperty) =>
    normalized.includes(property.leafKey) ||
    normalized.some((alias) => alias.length > 1 && property.fullKey.endsWith(alias)) ||
    normalized.some((alias) => alias.length > 4 && property.fullKey.includes(alias));
  return properties.filter(matches);
}

function findProperty(properties: FlatProperty[], aliases: string[]) {
  return findProperties(properties, aliases)[0];
}

function propertyMatchScore(property: FlatProperty, aliases: string[]) {
  const normalized = aliases.map(normalize).filter(Boolean);
  let score = 0;
  normalized.forEach((alias, index) => {
    const aliasPriority = Math.max(0, 40 - index);
    if (property.leafKey === alias) score = Math.max(score, 900 + aliasPriority);
    else if (alias.length > 1 && property.fullKey.endsWith(alias)) {
      score = Math.max(score, 700 + aliasPriority);
    }
    else if (alias.length > 4 && property.fullKey.includes(alias)) {
      score = Math.max(score, 350 + aliasPriority);
    }
  });
  return score;
}

function unitEvidenceScore(value: string | number | boolean, targetUnit: string) {
  if (typeof value !== "string") return 0;
  const text = value.toLowerCase().replace(/\s+/g, "");
  const unit = normalizeUnit(targetUnit);
  if (unit === "m3" && /(m³|m3|ft³|ft3|cuft|mm³|mm3|cm³|cm3|liter|litre)/.test(text)) {
    return 260;
  }
  if (unit === "m2" && /(m²|m2|ft²|ft2|sqft|mm²|mm2|cm²|cm2)/.test(text)) {
    return 260;
  }
  if (unit === "m" && /(mm|cm|\bm\b|ft|foot|feet|inch|\bin\b)/.test(text)) return 180;
  if (["tan", "ton", "tonne", "tonnes"].includes(unit) && /(kg|ton|tấn|lb)/.test(text)) {
    return 220;
  }
  return 0;
}

function bestConvertedProperty(
  properties: FlatProperty[],
  aliases: string[],
  targetUnit: string,
) {
  return findProperties(properties, aliases)
    .map((property) => {
      if (typeof property.value === "boolean") return null;
      const value = convertValue(property.value, targetUnit);
      if (value === null || !Number.isFinite(value) || value <= 0) return null;
      const leaf = property.leafKey;
      const wrapperScore = ["displayvalue", "display", "formattedvalue", "valuewithunits"].includes(
        leaf,
      )
        ? 180
        : ["rawvalue", "internalvalue"].includes(leaf)
          ? -120
          : 0;
      return {
        property,
        value,
        score:
          propertyMatchScore(property, aliases) +
          wrapperScore +
          unitEvidenceScore(property.value, targetUnit),
      };
    })
    .filter(
      (candidate): candidate is { property: FlatProperty; value: number; score: number } =>
        Boolean(candidate),
    )
    .sort((a, b) => b.score - a.score)[0];
}

function bestDisplayProperty(properties: FlatProperty[], aliases: string[]) {
  return findProperties(properties, aliases)
    .map((property) => {
      if (typeof property.value === "boolean") return null;
      const value = String(property.value).trim();
      if (!value || /^(0|false|null|undefined)$/i.test(value)) return null;
      const wrapperScore = [
        "displayvalue",
        "display",
        "formattedvalue",
        "valuewithunits",
      ].includes(property.leafKey)
        ? 180
        : ["rawvalue", "internalvalue"].includes(property.leafKey)
          ? -120
          : 0;
      const unitScore = /(?:mm|cm|m|ft|in|ø|×|x)\b|[²³]/i.test(value) ? 90 : 0;
      return {
        property,
        value,
        score: propertyMatchScore(property, aliases) + wrapperScore + unitScore,
      };
    })
    .filter(
      (candidate): candidate is { property: FlatProperty; value: string; score: number } =>
        Boolean(candidate),
    )
    .sort((a, b) => b.score - a.score)[0];
}

function propertyDisplayText(
  properties: FlatProperty[],
  aliases: string[],
  fallback = "",
) {
  return bestDisplayProperty(properties, aliases)?.value || fallback;
}

function propertyText(properties: FlatProperty[], aliases: string[], fallback = "") {
  const property = findProperty(properties, aliases);
  return property ? String(property.value).trim() : fallback;
}

function readDimensions(properties: FlatProperty[]) {
  const explicitSize = propertyDisplayText(properties, [
    "Size",
    "Overall Size",
    "Nominal Size",
    "Kích thước",
  ]);
  const values: DimensionParameters = {
    size: explicitSize,
    width: propertyDisplayText(properties, [
      "Width",
      "Overall Width",
      "Nominal Width",
      "Rough Width",
      "b",
      "Chiều rộng",
    ]),
    height: propertyDisplayText(properties, [
      "Height",
      "Overall Height",
      "Nominal Height",
      "Rough Height",
      "Unconnected Height",
      "h",
      "Chiều cao",
    ]),
    depth: propertyDisplayText(properties, [
      "Depth",
      "Overall Depth",
      "Nominal Depth",
      "Chiều sâu",
    ]),
    diameter: propertyDisplayText(properties, [
      "Diameter",
      "Nominal Diameter",
      "Outside Diameter",
      "Bar Diameter",
      "Rebar Diameter",
      "Đường kính",
    ]),
    thickness: propertyDisplayText(properties, [
      "Thickness",
      "Wall Thickness",
      "Slab Thickness",
      "Insulation Thickness",
      "t",
      "Chiều dày",
    ]),
    length: propertyDisplayText(properties, [
      "Length",
      "Cut Length",
      "Centerline Length",
      "Overall Length",
      "l",
      "Chiều dài",
    ]),
  };
  const parts = [
    ["W", values.width],
    ["H", values.height],
    ["D", values.depth],
    ["Ø", values.diameter],
    ["T", values.thickness],
    ["L", values.length],
  ]
    .map(([label, value]) => (value ? `${label} ${value}` : null))
    .filter((part): part is string => Boolean(part));
  return {
    summary: explicitSize || [...new Set(parts)].slice(0, 6).join(" × "),
    parameters: values,
  };
}

function parseNumber(value: string | number | boolean) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return value ? 1 : 0;
  const compact = value.replace(/[\s\u00a0']/g, "");
  const match = compact.match(/[-+]?\d[\d.,]*/);
  if (!match) return null;
  let numeric = match[0];
  const comma = numeric.lastIndexOf(",");
  const dot = numeric.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    const decimal = comma > dot ? "," : ".";
    const thousands = decimal === "," ? /\./g : /,/g;
    numeric = numeric.replace(thousands, "").replace(decimal, ".");
  } else if (comma >= 0) {
    numeric = numeric.replace(/\./g, "").replace(",", ".");
  } else {
    numeric = numeric.replace(/,/g, "");
  }
  const parsed = Number(numeric);
  return Number.isFinite(parsed) ? parsed : null;
}

function unitText(value: string | number | boolean) {
  return String(value).toLowerCase().replace(/\s+/g, "");
}

function lengthMeters(value: string | number | boolean) {
  const text = String(value);
  const imperial = text.match(/([-+]?\d+(?:[.,]\d+)?)\s*'\s*(\d+(?:[.,]\d+)?)?\s*"?/);
  if (imperial) {
    const feet = parseNumber(imperial[1]) || 0;
    const inches = parseNumber(imperial[2] || "0") || 0;
    return feet * 0.3048 + inches * 0.0254;
  }
  const number = parseNumber(value);
  if (number === null) return null;
  const unit = unitText(value);
  if (unit.includes("mm")) return number / 1000;
  if (unit.includes("cm")) return number / 100;
  if (unit.includes("ft") || unit.includes("foot") || unit.includes("feet")) {
    return number * 0.3048;
  }
  if (unit.includes("in") || unit.includes("inch")) return number * 0.0254;
  return number;
}

function areaSquareMeters(value: string | number | boolean) {
  const number = parseNumber(value);
  if (number === null) return null;
  const unit = unitText(value);
  if (/mm(?:²|2)/.test(unit)) return number / 1_000_000;
  if (/cm(?:²|2)/.test(unit)) return number / 10_000;
  if (/ft(?:²|2)/.test(unit) || unit.includes("sqft")) return number * 0.09290304;
  if (/in(?:²|2)/.test(unit) || unit.includes("sqin")) return number * 0.00064516;
  return number;
}

function volumeCubicMeters(value: string | number | boolean) {
  const number = parseNumber(value);
  if (number === null) return null;
  const unit = unitText(value);
  if (/mm(?:³|3)/.test(unit)) return number / 1_000_000_000;
  if (/cm(?:³|3)/.test(unit)) return number / 1_000_000;
  if (/ft(?:³|3)/.test(unit) || unit.includes("cuft")) return number * 0.028316846592;
  if (/in(?:³|3)/.test(unit) || unit.includes("cuin")) return number * 0.000016387064;
  if (unit.includes("liter") || unit.includes("litre") || /\dl$/.test(unit)) {
    return number / 1000;
  }
  return number;
}

function massTonnes(value: string | number | boolean) {
  const number = parseNumber(value);
  if (number === null) return null;
  const unit = unitText(value);
  if (unit.includes("kg")) return number / 1000;
  if (unit.includes("lb")) return (number * 0.45359237) / 1000;
  return number;
}

function convertValue(value: string | number | boolean, targetUnit: string) {
  const unit = normalizeUnit(targetUnit);
  if (unit === "m") return lengthMeters(value);
  if (unit === "mm") {
    const meters = lengthMeters(value);
    return meters === null ? null : meters * 1000;
  }
  if (unit === "m2") return areaSquareMeters(value);
  if (unit === "m3") return volumeCubicMeters(value);
  if (["tan", "ton", "tonne", "tonnes"].includes(unit)) return massTonnes(value);
  return parseNumber(value);
}

function wildcardMatch(value: string, pattern?: string | null) {
  if (!pattern || pattern === "*") return true;
  const expression = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${expression}$`, "i").test(value);
}

function splitRuleValues(value?: string | null) {
  return (value || "")
    .split(/[|;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitRuleConditionGroups(value?: string | null) {
  return (value || "")
    .split(/\s*&&\s*/)
    .map((group) => splitRuleValues(group))
    .filter((group) => group.length);
}

function hasParameterCondition(rule: ApsExtractionRule) {
  return Boolean(
    splitRuleConditionGroups(rule.matchParameterNames).length &&
      splitRuleConditionGroups(rule.matchParameterValues).length,
  );
}

function ruleParameterMatchScore(
  properties: FlatProperty[],
  rule: ApsExtractionRule,
) {
  const parameterGroups = splitRuleConditionGroups(rule.matchParameterNames);
  const expectedGroups = splitRuleConditionGroups(rule.matchParameterValues);
  if (
    !parameterGroups.length ||
    parameterGroups.length !== expectedGroups.length
  ) {
    return 0;
  }

  let totalScore = (parameterGroups.length - 1) * 10_000;
  for (let index = 0; index < parameterGroups.length; index += 1) {
    let groupScore = 0;
    for (const property of findProperties(properties, parameterGroups[index])) {
      const actual = normalize(String(property.value));
      if (!actual) continue;
      for (const expectedValue of expectedGroups[index]) {
        const expected = normalize(expectedValue);
        if (!expected) continue;
        if (actual === expected) {
          groupScore = Math.max(groupScore, 2_000 + expected.length);
        } else if (expected.length >= 4 && actual.includes(expected)) {
          groupScore = Math.max(groupScore, 1_000 + expected.length);
        }
      }
    }
    // Every group is mandatory. This enables rules such as
    // System && Material && Schedule/Type without changing the stored schema.
    if (!groupScore) return 0;
    totalScore += groupScore;
  }
  return totalScore;
}

function ruleShadowKey(rule: ApsExtractionRule) {
  return [
    rule.category,
    rule.parameterName,
    rule.formula,
    rule.unit,
  ].join("|");
}

/**
 * When a Category contains multiple MEP systems, the best matching Parameter
 * rule replaces the generic Category fallback for the same quantity basis.
 * Unrelated generic rules (for example two architectural wall quantities) are
 * intentionally preserved.
 */
function applicableRulesForElement(
  properties: FlatProperty[],
  family: string,
  type: string,
  rules: ApsExtractionRule[],
) {
  const familyAndTypeMatches = rules.filter(
    (rule) =>
      wildcardMatch(family, rule.familyPattern) &&
      wildcardMatch(type, rule.typePattern),
  );
  const bestSystemRules = new Map<
    string,
    { rule: ApsExtractionRule; score: number }
  >();

  for (const rule of familyAndTypeMatches) {
    if (!hasParameterCondition(rule)) continue;
    const score = ruleParameterMatchScore(properties, rule);
    if (!score) continue;
    const key = ruleShadowKey(rule);
    const current = bestSystemRules.get(key);
    if (
      !current ||
      score > current.score ||
      (score === current.score &&
        (rule.priority ?? Number.MAX_SAFE_INTEGER) <
          (current.rule.priority ?? Number.MAX_SAFE_INTEGER))
    ) {
      bestSystemRules.set(key, { rule, score });
    }
  }

  const shadowedKeys = new Set(bestSystemRules.keys());
  return [
    ...familyAndTypeMatches.filter(
      (rule) =>
        !hasParameterCondition(rule) &&
        !shadowedKeys.has(ruleShadowKey(rule)),
    ),
    ...[...bestSystemRules.values()].map((item) => item.rule),
  ];
}

function categoryMatches(category: string, ruleCategory: string) {
  const actual = normalize(category);
  const aliases = [
    ruleCategory,
    ...(CATEGORY_LABELS[ruleCategory] || []),
    ...(CATEGORY_EXTRA_ALIASES[ruleCategory] || []),
  ].map(normalize);
  return aliases.some((alias) => actual === alias || actual.endsWith(alias));
}

function matchingRuleCategory(name: string, rules: ApsExtractionRule[]) {
  const matchingRule = rules.find(
    (rule) => rule.enabled !== false && categoryMatches(name, rule.category),
  );
  return matchingRule ? name.trim() : null;
}

function treeLevelName(value: string) {
  const cleaned = value
    .replace(/\s*\[(?:\d+|[a-f0-9-]{8,})\]\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const normalized = cleaned
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[_.:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const isNamedLevel =
    /^(?:level|lvl|tang|storey|story)\s*(?:ham\s*)?(?:b|l|f)?\s*[- ]?\d+[a-z]?$/i.test(
      normalized,
    ) ||
    /^(?:floor)\s*(?:b|l|f)?\s*[- ]?\d+[a-z]?$/i.test(normalized) ||
    /^(?:basement|ground|roof|mezzanine|tret|ham|mai)(?:\s+(?:floor|level))?(?:\s+\d+)?$/i.test(
      normalized,
    ) ||
    /^(?:b\d+|l\d+|f\d+|gf|rf|ug\d+|lg\d+)$/i.test(normalized);
  return isNamedLevel ? cleaned : null;
}

/**
 * APS returns properties as a flat list, while Revit Category is commonly only
 * represented by an ancestor node in the object tree. Carry that ancestor
 * Category onto the actual descendant element before applying QS rules.
 */
export function enrichPropertiesWithObjectTree(
  collection: ModelDerivativeProperty[],
  objectTree: ModelDerivativeObjectTreeNode[],
  rules: ApsExtractionRule[],
) {
  const hierarchy = new Map<
    number,
    {
      category: string | null;
      level: string | null;
      role: "category-container" | "branch" | "leaf";
    }
  >();

  const visit = (
    node: ModelDerivativeObjectTreeNode,
    inheritedCategory: string | null,
    inheritedLevel: string | null,
    ancestors: string[],
  ) => {
    const children = Array.isArray(node.objects) ? node.objects : [];
    const ownCategory = node.name ? matchingRuleCategory(node.name, rules) : null;
    const ownLevel = node.name ? treeLevelName(node.name) : null;
    const ancestorLevel = [...ancestors]
      .reverse()
      .map(treeLevelName)
      .find((value): value is string => Boolean(value)) || null;
    hierarchy.set(node.objectid, {
      // A Category container describes its descendants, not itself.
      category: inheritedCategory,
      level: inheritedLevel || ancestorLevel,
      role: ownCategory ? "category-container" : children.length ? "branch" : "leaf",
    });
    const descendantCategory = ownCategory || inheritedCategory;
    // Revit object trees are not consistent across versions/views. A Level can
    // be above Category or below Family/Type, so discover it at every node and
    // carry the nearest value to the actual placed instance.
    const descendantLevel = ownLevel || inheritedLevel || ancestorLevel;
    const nextAncestors = node.name ? [...ancestors, node.name] : ancestors;
    children.forEach((child) =>
      visit(child, descendantCategory, descendantLevel, nextAncestors),
    );
  };
  objectTree.forEach((node) => visit(node, null, null, []));

  return collection.map((element) => {
    const context = hierarchy.get(element.objectid);
    if (!context) return element;
    return {
      ...element,
      properties: {
        ...(element.properties || {}),
        __APS_HIERARCHY__: {
          Category: context.category || "",
          Level: context.level || "",
          NodeRole: context.role,
        },
      },
    };
  });
}

const LEVEL_PARAMETER_ALIASES = [
  "Level",
  "Reference Level",
  "Schedule Level",
  "Family Level",
  "Placement Level",
  "Base Constraint",
  "Base Level",
  "Associated Level",
  "Host Level",
  "Level Name",
  "Floor Level",
  "Story Level",
  "Building Story",
  "Lower Level",
  "Upper Level",
  "Top Level",
  "Top Constraint",
  "Tầng",
  "Tầng tham chiếu",
  "Tầng liên kết",
  "Cao độ tham chiếu",
  "__APS_HIERARCHY__.Level",
];

function readElementLevel(properties: FlatProperty[]) {
  const invalidLevel = /^(?:none|not associated|unconnected|không xác định|chưa xác định|null|undefined|-1)$/i;
  const unitOnly = /^[-+]?\d+(?:[.,]\d+)?\s*(?:mm|cm|m|ft|in)?$/i;
  return findProperties(properties, LEVEL_PARAMETER_ALIASES)
    .map((property) => {
      if (typeof property.value === "boolean") return null;
      const value = String(property.value).trim();
      if (!value || invalidLevel.test(value) || unitOnly.test(value)) return null;
      const wrapperScore = [
        "displayvalue",
        "display",
        "formattedvalue",
        "valuewithunits",
      ].includes(property.leafKey)
        ? 180
        : ["rawvalue", "internalvalue"].includes(property.leafKey)
          ? -120
          : 0;
      const contextScore = /constraints|constraint|phasing|identity|aps hierarchy/i.test(
        property.path,
      )
        ? 80
        : 0;
      const nameScore = treeLevelName(value) ? 140 : 0;
      return {
        value,
        score:
          propertyMatchScore(property, LEVEL_PARAMETER_ALIASES) +
          wrapperScore +
          contextScore +
          nameScore,
      };
    })
    .filter((candidate): candidate is { value: string; score: number } => Boolean(candidate))
    .sort((a, b) => b.score - a.score)[0]?.value || "Không xác định";
}

function categoryCandidates(properties: FlatProperty[], elementName?: string) {
  const explicit = findProperties(properties, [
    "Category",
    "Revit Category",
    "Revit Category Type Id",
    "Category Name",
    "BuiltInCategory",
    "__category__",
  ]).map((property) => String(property.value).trim());
  if (elementName) explicit.push(elementName.trim());
  return [...new Set(explicit.filter(Boolean))];
}

function quantityForRule(properties: FlatProperty[], rule: ApsExtractionRule) {
  const formula = normalize(rule.formula);
  const unit = normalizeUnit(rule.unit);
  if (formula === "count" || ["cai", "bo", "ea", "pcs"].includes(unit)) return 1;

  if (formula === "rebarweightton") {
    const volume = bestConvertedProperty(
      properties,
      ["REBAR_VOLUME", "Rebar Volume", "Reinforcement Volume", "Volume"],
      "m³",
    );
    if (volume) {
      return volume.value * 7.85;
    }
    const length = bestConvertedProperty(
      properties,
      [rule.parameterName, ...(PARAMETER_ALIASES[rule.parameterName] || [])],
      "m",
    );
    const diameter = bestConvertedProperty(
      properties,
      ["Bar Diameter", "Rebar Diameter", "Diameter", "Đường kính"],
      "m",
    );
    if (!length || !diameter) return null;
    const diameterMillimeters = diameter.value * 1000;
    return (length.value * diameterMillimeters * diameterMillimeters) / 162 / 1000;
  }

  return (
    bestConvertedProperty(
      properties,
      [rule.parameterName, ...(PARAMETER_ALIASES[rule.parameterName] || [])],
      rule.unit,
    )?.value ?? null
  );
}

function isCountRule(rule: ApsExtractionRule) {
  const formula = normalize(rule.formula);
  const unit = normalizeUnit(rule.unit);
  return formula === "count" || ["cai", "bo", "ea", "pcs"].includes(unit);
}

function numericParameterDiagnostics(properties: FlatProperty[]) {
  const quantityTerms = [
    "volume",
    "area",
    "length",
    "width",
    "height",
    "depth",
    "thickness",
    "diameter",
    "the tich",
    "dien tich",
    "chieu dai",
  ].map(normalize);
  return properties
    .filter(
      (property) =>
        typeof property.value !== "boolean" &&
        parseNumber(property.value) !== null &&
        quantityTerms.some((term) => property.fullKey.includes(term)),
    )
    .map((property) => property.path)
    .filter((path, index, paths) => path && paths.indexOf(path) === index)
    .slice(0, 12);
}

function round(value: number) {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

function requiresReview(rule: ApsExtractionRule) {
  const formula = normalize(rule.formula);
  const normCode = rule.normCode?.trim() || "";
  const isGroupOrRange =
    normCode.toUpperCase().startsWith("N/A") ||
    normCode.includes("/") ||
    /[–—]/.test(normCode) ||
    normCode
      .split(/\s+/)
      .filter(Boolean)
      .some((part) => /\d00$/.test(part));
  return (
    !normCode ||
    isGroupOrRange ||
    !["value", "count", "rebarweightton"].includes(formula)
  );
}

export function buildModelDerivativeResult(
  collection: ModelDerivativeProperty[],
  rules: ApsExtractionRule[],
  options: { sourceModel: string },
) {
  const enabledRules = rules.filter((rule) => rule.enabled !== false);
  const eligibleIds = new Set<number>();
  const matchedIds = new Set<number>();
  const aggregates = new Map<string, AggregateRow>();
  const warnings: Array<Record<string, unknown>> = [];
  const elementTraces: Array<Record<string, unknown>> = [];
  const unmappedCategories = new Map<string, number>();
  const quantityDiagnostics = new Map<
    string,
    { affectedElements: number; availableParameters: Set<string> }
  >();

  for (const element of collection) {
    const properties = flattenProperties(element.properties || {});
    const hierarchyRole = propertyText(properties, [
      "__APS_HIERARCHY__.NodeRole",
      "NodeRole",
    ]);
    if (hierarchyRole === "category-container") {
      continue;
    }
    const candidates = categoryCandidates(properties, element.name);
    const matchedRules = enabledRules
      .map((rule) => {
        const explicitCategory = candidates.find((candidate) =>
          categoryMatches(candidate, rule.category),
        );
        const inferredCategory =
          explicitCategory ||
          properties.find(
            (property) =>
              typeof property.value === "string" &&
              categoryMatches(property.value, rule.category),
          )?.value;
        return inferredCategory
          ? { rule, category: String(inferredCategory).trim() }
          : null;
      })
      .filter((match): match is { rule: ApsExtractionRule; category: string } =>
        Boolean(match),
      );
    if (!matchedRules.length) {
      const detected = candidates[0];
      if (detected) {
        unmappedCategories.set(detected, (unmappedCategories.get(detected) || 0) + 1);
      }
      continue;
    }
    const category = matchedRules[0].category;
    const matchingCategoryRules = matchedRules.map((match) => match.rule);
    // Family and Type nodes can have a Revit externalId as well. APS exposes
    // them as branches in the tree, but they are definitions rather than
    // placed instances. Counting those nodes created duplicate Door rows with
    // no Level. Value-based rules still keep branches because compound hosts
    // such as walls can legitimately carry geometry quantities.
    if (
      hierarchyRole === "branch" &&
      matchingCategoryRules.every(isCountRule)
    ) {
      continue;
    }
    eligibleIds.add(element.objectid);

    const family = propertyDisplayText(properties, ["Family", "Family Name"]);
    const type = propertyDisplayText(
      properties,
      [
        "Type",
        "Type Name",
        "Family and Type",
        "System Type",
        "Loại",
        "Tên loại",
      ],
      family || element.name || "Không xác định",
    );
    const level = readElementLevel(properties);
    const zone = propertyDisplayText(
      properties,
      ["BIM_ZONE", "BIM Zone", "Zone"],
      "Không xác định",
    );
    const dimensionData = readDimensions(properties);
    const dimensions = dimensionData.summary;
    const description = propertyDisplayText(properties, [
      "Description",
      "Type Description",
      "Family Description",
      "Assembly Description",
      "System Description",
      "Mô tả",
    ]);
    const elementId = propertyDisplayText(
      properties,
      ELEMENT_ID_PARAMETER_ALIASES,
      String(element.objectid),
    );
    const externalId = element.externalId?.trim() || "";
    const sourceSystem = propertyDisplayText(properties, SYSTEM_PARAMETER_ALIASES);
    const sourceScheduleType = propertyDisplayText(
      properties,
      SCHEDULE_TYPE_PARAMETER_ALIASES,
      type,
    );
    const sourceMaterial = propertyDisplayText(
      properties,
      MATERIAL_PARAMETER_ALIASES,
    );

    const applicableRules = applicableRulesForElement(
      properties,
      family,
      type,
      matchingCategoryRules,
    );

    for (const rule of applicableRules) {
      const rawQuantity = quantityForRule(properties, rule);
      if (rawQuantity === null || !Number.isFinite(rawQuantity) || rawQuantity <= 0) {
        const diagnostic = quantityDiagnostics.get(rule.parameterName) || {
          affectedElements: 0,
          availableParameters: new Set<string>(),
        };
        diagnostic.affectedElements += 1;
        numericParameterDiagnostics(properties).forEach((parameter) =>
          diagnostic.availableParameters.add(parameter),
        );
        quantityDiagnostics.set(rule.parameterName, diagnostic);
        if (warnings.length < 200) {
          warnings.push({
            code: "QUANTITY_UNAVAILABLE",
            message: `Không đọc được ${rule.parameterName} cho phần tử ${element.objectid}.`,
            elementId: element.objectid,
            ruleId: rule.id || null,
          });
        }
        continue;
      }

      matchedIds.add(element.objectid);
      const numericFactor = Number(rule.factor);
      const factor = Number.isFinite(numericFactor) ? numericFactor : 1;
      const quantity = round(rawQuantity * factor);
      const isMepf = MEPF_DISCIPLINES.has(rule.discipline);
      const rowSourceSystem = isMepf ? sourceSystem : "";
      const rowScheduleType = isMepf ? sourceScheduleType : "";
      const rowMaterial = isMepf ? sourceMaterial : "";
      const key = [
        rule.workCode,
        rule.normCode || "",
        rule.systemCode || "",
        rowSourceSystem,
        rowScheduleType,
        rowMaterial,
        level,
        zone,
        type,
        dimensions,
        description,
        rule.unit,
      ].join("|");
      const row = aggregates.get(key) || {
        workCode: rule.workCode,
        normCode: rule.normCode || null,
        workName: rule.workName,
        discipline: rule.discipline,
        unit: rule.unit,
        quantity: 0,
        elementCount: 0,
        sourceCategory: category,
        systemCode: rule.systemCode || "",
        systemName: rule.systemName || "",
        sourceSystem: rowSourceSystem,
        scheduleType: rowScheduleType,
        material: rowMaterial,
        level,
        zone,
        elementType: type,
        dimensions,
        dimensionParameters: dimensionData.parameters,
        description,
        elementIds: [],
        externalIds: [],
        needsReview: requiresReview(rule),
      };
      row.quantity = round(row.quantity + quantity);
      row.elementCount += 1;
      if (elementId && !row.elementIds.includes(elementId)) {
        row.elementIds.push(elementId);
      }
      if (externalId && !row.externalIds.includes(externalId)) {
        row.externalIds.push(externalId);
      }
      aggregates.set(key, row);

      if (elementTraces.length < 500) {
        elementTraces.push({
          elementId: element.objectid,
          externalId: element.externalId || null,
          category,
          systemCode: rule.systemCode || null,
          systemName: rule.systemName || null,
          sourceSystem: rowSourceSystem || null,
          scheduleType: rowScheduleType || null,
          material: rowMaterial || null,
          family,
          type,
          level,
          zone,
          dimensions,
          dimensionParameters: dimensionData.parameters,
          description,
          workCode: rule.workCode,
          normCode: rule.normCode || null,
          unit: rule.unit,
          quantity,
          sourceParameter: rule.parameterName,
        });
      }
    }
  }

  const boqRows = [...aggregates.values()].sort((a, b) =>
    [a.discipline, a.workCode, a.sourceSystem, a.material, a.scheduleType, a.level, a.elementType, a.zone, a.dimensions, a.description]
      .join("|")
      .localeCompare(
        [b.discipline, b.workCode, b.sourceSystem, b.material, b.scheduleType, b.level, b.elementType, b.zone, b.dimensions, b.description].join("|"),
        "vi",
      ),
  );
  const elementCount = eligibleIds.size;
  const matchedElementCount = matchedIds.size;
  const categoryDiagnostics = [...unmappedCategories.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([category, count]) => ({ category, count }));
  return {
    engine: "Autodesk APS Model Derivative",
    sourceModel: options.sourceModel,
    revitVersion: "APS translated",
    summary: {
      elementCount,
      matchedElementCount,
      boqRowCount: boqRows.length,
      warningCount: warnings.length,
      mappingRate: elementCount ? round((matchedElementCount * 100) / elementCount) : 0,
    },
    boqRows,
    elementTraces,
    warnings,
    categoryDiagnostics,
    quantityDiagnostics: [...quantityDiagnostics.entries()].map(
      ([parameterName, diagnostic]) => ({
        parameterName,
        affectedElements: diagnostic.affectedElements,
        availableParameters: [...diagnostic.availableParameters].slice(0, 20),
      }),
    ),
  };
}
