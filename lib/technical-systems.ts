export type TechnicalSystemKind = "air" | "pipe" | "electrical";

export type TechnicalSystem = {
  code: string;
  name: string;
  englishName?: string;
  rgb: string;
  discipline: "HVAC" | "Cấp thoát nước" | "PCCC" | "Điện";
  kind: TechnicalSystemKind;
  matchValues: string[];
  normGroup: string;
};

/**
 * Revit and APS expose the same system identity under different property names
 * depending on Category, template, language and Revit version. A system rule
 * succeeds when any one of these parameters contains one of its configured
 * identity values.
 */
export const SYSTEM_PARAMETER_ALIASES = [
  "System Abbreviation",
  "System Classification",
  "System Type",
  "System Name",
  "System Description",
  "Service Type",
  "Service Name",
  "System Designation",
  "RBS_SYSTEM_NAME_PARAM",
  "RBS_SYSTEM_ABBREVIATION_PARAM",
  "RBS_SYSTEM_CLASSIFICATION_PARAM",
  "RBS_DUCT_SYSTEM_TYPE_PARAM",
  "RBS_PIPING_SYSTEM_TYPE_PARAM",
  "RBS_SERVICE_TYPE_PARAM",
  "BIM_SYSTEM",
  "BIM System",
  "Tên hệ thống",
  "Phân loại hệ thống",
  "Viết tắt hệ thống",
];

/**
 * Material and Schedule can live on the placed instance, its Revit Type, a
 * pipe/duct segment, or a Fabrication service depending on the authoring
 * template. Keep the aliases central so extraction and rule authoring use the
 * same vocabulary across Revit 2023–2027 and Forma/AEC Data Model.
 */
export const MATERIAL_PARAMETER_ALIASES = [
  "Material",
  "Material Name",
  "System Material",
  "Pipe Material",
  "Duct Material",
  "Segment Material",
  "Fabrication Material",
  "Structural Material",
  "RBS_PIPE_MATERIAL_PARAM",
  "RBS_DUCT_MATERIAL_PARAM",
  "RBS_PIPE_SEGMENT_MATERIAL_PARAM",
  "Vật liệu",
  "Tên vật liệu",
];

export const SCHEDULE_TYPE_PARAMETER_ALIASES = [
  "Schedule/Type",
  "Schedule Type",
  "Pipe Schedule",
  "Duct Schedule",
  "Schedule",
  "Segment Description",
  "Segment Name",
  "Service Type",
  "Type Name",
  "Family and Type",
  "Type",
  "RBS_PIPE_SCHEDULE_PARAM",
  "RBS_PIPE_SEGMENT_PARAM",
  "RBS_SERVICE_TYPE_PARAM",
  "Cấp ống",
  "Quy cách",
  "Loại",
];

export const ELEMENT_ID_PARAMETER_ALIASES = [
  "Element ID",
  "Element Id",
  "ElementId",
  "Revit Element ID",
  "Revit Element Id",
  "Revit ID",
  "ID phần tử",
  "Mã phần tử",
];

export const MEPF_DISCIPLINES = new Set([
  "MEP",
  "HVAC",
  "Điện",
  "Cấp thoát nước",
  "PCCC",
]);

const system = (
  code: string,
  name: string,
  englishName: string,
  rgb: string,
  discipline: TechnicalSystem["discipline"],
  kind: TechnicalSystemKind,
  normGroup: string,
  aliases: string[] = [],
): TechnicalSystem => ({
  code,
  name,
  englishName,
  rgb,
  discipline,
  kind,
  normGroup,
  matchValues: [code, name, englishName, ...aliases].filter(Boolean),
});

/**
 * Danh mục được chuẩn hóa từ “QUY ĐỊNH VỀ MÀU SẮC HỆ THỐNG KỸ THUẬT”.
 * Mã định mức là mã nhóm TT 38/2026/TT-BXD; mã chi tiết vẫn cần QS chốt
 * theo vật liệu, kích thước, cao độ và biện pháp thi công.
 */
export const TECHNICAL_SYSTEMS: TechnicalSystem[] = [
  // ACMV — hệ ống gió
  system("SAD", "Hệ ống gió cấp", "Supply Air", "000,127,255", "HVAC", "air", "BB.60000"),
  system("RAD", "Hệ ống gió hồi", "Return Air", "000,255,000", "HVAC", "air", "BB.60000"),
  system("OAD", "Hệ ống gió ngoài trời", "Outside Air", "255,128,128", "HVAC", "air", "BB.60000", ["Outdoor Air"]),
  system("FAD", "Hệ ống gió tươi", "Fresh Air", "128,255,255", "HVAC", "air", "BB.60000"),
  system("EAD", "Hệ ống gió thải chung", "Exhaust Air", "128,000,255", "HVAC", "air", "BB.60000", ["General Exhaust Air"]),
  system("KEA", "Hệ ống gió thải khu vực bếp", "Kitchen Exhaust Air", "210,105,030", "HVAC", "air", "BB.60000"),
  system("TEA", "Hệ ống gió thải toilet", "Toilet Exhaust Air", "129,064,000", "HVAC", "air", "BB.60000", ["Toilet Exhaust"]),
  system("SEA", "Hệ ống hút khói", "Smoke Exhaust Air", "190,100,000", "HVAC", "air", "BB.60000", ["Smoke Exhaust"]),
  system("PAD", "Hệ ống gió tạo áp", "Pressure Air", "000,104,078", "HVAC", "air", "BB.60000", ["Presure Air", "Pressurization Air"]),

  // ACMV — hệ đường ống
  system("CHWS", "Hệ cấp nước Chiller", "Chiller Water Supply", "063,255,000", "HVAC", "pipe", "BB.30000–BB.50000", ["Chilled Water Supply", "Hydronic Supply"]),
  system("CHWR", "Hệ hồi nước Chiller", "Chiller Water Return", "000,255,191", "HVAC", "pipe", "BB.30000–BB.50000", ["Chilled Water Return", "Hydronic Return"]),
  system("CTS", "Hệ cấp nước tháp giải nhiệt", "Cooling Tower Supply", "125,000,255", "HVAC", "pipe", "BB.30000–BB.50000", ["Condenser Water Supply"]),
  system("CTR", "Hệ hồi nước tháp giải nhiệt", "Cooling Tower Return", "115,115,185", "HVAC", "pipe", "BB.30000–BB.50000", ["Condenser Water Return"]),
  system("EP", "Hệ ống cân bằng tháp giải nhiệt", "Equalizer Pipe", "064,128,128", "HVAC", "pipe", "BB.30000–BB.50000"),
  system("CD", "Hệ ống thoát nước ngưng", "Condenser Drain", "191,255,000", "HVAC", "pipe", "BB.30000–BB.50000", ["Condensate Drain"]),
  system("GAS", "Hệ ống gas cấp và hồi", "Refrigerant Gas", "193,193,000", "HVAC", "pipe", "BB.30000–BB.50000", ["Gas", "Refrigerant"]),

  // Điện — máng cáp, thang cáp và ống luồn dây
  system("BW", "Cấp điện Busway", "Busway", "255,191,000", "Điện", "electrical", "BA.14000", ["Bus Duct"]),
  system("MV", "Cấp điện nguồn trung thế", "Medium Voltage", "255,085,000", "Điện", "electrical", "BA.14000"),
  system("LV", "Cấp điện nguồn hạ thế", "Low Voltage", "192,192,192", "Điện", "electrical", "BA.14000", ["Lower Voltage", "Power"]),
  system("ELV", "Điện nhẹ, TTLL", "Extra Low Voltage", "175,238,238", "Điện", "electrical", "BD.42000", ["Extra Lower Voltage", "Data", "Communication", "Security"]),
  system("FA", "Báo cháy", "Fire Alarm", "255,127,080", "Điện", "electrical", "BD.41100"),

  // Cấp thoát nước
  system("CWS", "Hệ cấp nước lạnh sinh hoạt", "Cold Water Supply", "000,128,255", "Cấp thoát nước", "pipe", "BB.30000–BB.50000", ["Domestic Cold Water"]),
  system("HWS", "Hệ cấp nước nóng sinh hoạt", "Hot Water Supply", "255,000,128", "Cấp thoát nước", "pipe", "BB.30000–BB.50000", ["Domestic Hot Water"]),
  system("HWR", "Hệ hồi nước nóng sinh hoạt", "Hot Water Return", "255,100,255", "Cấp thoát nước", "pipe", "BB.30000–BB.50000", ["Domestic Hot Water Return"]),
  system("BWS", "Hệ thống thoát thải đen", "Black Sewage", "160,000,008", "Cấp thoát nước", "pipe", "BB.30000–BB.50000", ["Black Water", "Sanitary"]),
  system("GWS", "Hệ thống thoát thải xám", "Grey Sewage", "255,127,000", "Cấp thoát nước", "pipe", "BB.30000–BB.50000", ["Gray Sewage", "Grey Water", "Gray Water"]),
  system("KP", "Hệ thống thoát bếp", "Kitchen Drainage Pipe", "128,000,128", "Cấp thoát nước", "pipe", "BB.30000–BB.50000", ["Kitchen Drainage", "Kitchen Waste"]),
  system("RWP", "Hệ thống thoát nước mưa", "Rainwater Pipe", "000,255,255", "Cấp thoát nước", "pipe", "BB.30000–BB.50000", ["Rain Water", "Storm"]),
  system("V", "Hệ thống thông hơi", "Vent", "135,206,235", "Cấp thoát nước", "pipe", "BB.30000–BB.50000", ["Sanitary Vent"]),

  // Phòng cháy chữa cháy
  system("SPK", "Hệ thống chữa cháy Sprinkler", "Sprinkler", "255,000,000", "PCCC", "pipe", "BD.40000", ["Wet Sprinkler", "Fire Protection Wet"]),
  system("FFH", "Hệ thống chữa cháy vách tường", "Fire Hydrant", "255,000,000", "PCCC", "pipe", "BD.40000", ["Hydrant", "Standpipe"]),
  system("FDR", "Hệ thống chữa cháy màn ngăn", "Firefighting Drencher", "255,000,191", "PCCC", "pipe", "BD.40000", ["Drencher", "Deluge"]),
  system("FFD", "Hệ thống chữa cháy khô", "Firefighting Dry", "255,170,234", "PCCC", "pipe", "BD.40000", ["Dry Sprinkler", "Fire Protection Dry"]),
  system("FFP", "Hệ thống chữa cháy dạng khí", "Firefighting Pneumatic", "189,000,141", "PCCC", "pipe", "BD.40000", ["Clean Agent", "Fire Suppression Gas"]),
  system("FDS", "Hệ thống thoát nước chữa cháy", "Fire Drainage System", "064,000,128", "PCCC", "pipe", "BB.30000–BB.50000", ["Fire Protection Drain"]),
];

export const TECHNICAL_SYSTEM_BY_CODE = new Map(
  TECHNICAL_SYSTEMS.map((item) => [item.code, item]),
);

export function systemRgbCss(rgb?: string | null) {
  if (!rgb) return "transparent";
  const values = rgb.split(",").map((value) => Number(value.trim()));
  return values.length === 3 && values.every(Number.isFinite)
    ? `rgb(${values.join(", ")})`
    : "transparent";
}
