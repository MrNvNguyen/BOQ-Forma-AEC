import {
  SYSTEM_PARAMETER_ALIASES,
  TECHNICAL_SYSTEMS,
  type TechnicalSystem,
} from "./technical-systems.ts";

export type DefaultQsRule = {
  category: string;
  categoryLabel: string;
  parameterName: string;
  workCode: string;
  normCode: string;
  workName: string;
  discipline: string;
  formula: "value" | "count" | "rebar_weight_ton";
  formulaLabel: string;
  unit: string;
  factor: number;
  priority: number;
  familyPattern?: string | null;
  typePattern?: string | null;
  systemCode?: string | null;
  systemName?: string | null;
  matchParameterNames?: string | null;
  matchParameterValues?: string | null;
};

// Mã nhóm theo TT 38/2026/TT-BXD. Mã chi tiết được chọn sau khi mô hình
// cung cấp đủ vật liệu, kích thước, cao độ và biện pháp thi công.
const NORM_CODE_BY_WORK_CODE: Record<string, string> = {
  // Kiến trúc
  "KT-TX-001": "AE.82000",
  "KT-TR-002": "AK.21000",
  "KT-LN-003": "AK.51000",
  "KT-TRN-004": "AK.60000",
  "KT-MAI-005": "AK.10000",
  "KT-CC-006": "AH.30000 / AI.63100",
  "KT-CC-007": "AH.30000 / AI.63100",
  "KT-MK-008": "AI.63200",
  "KT-MK-009": "AI.63200",
  "KT-LC-010": "AI.63200",
  "KT-CT-011": "AK.53000",
  "KT-DD-012": "AK.40000",
  "KT-PH-013": "N/A · Chỉ tiêu BIM",
  "KT-NT-014": "AK.70000",
  "KT-NT-015": "AK.70000",
  "KT-CQ-016": "N/A · Ngoài TT38",

  // Kết cấu
  "CT-BT-001": "AF.31000",
  "CT-CT-002": "AF.61000",
  "CT-BT-003": "AF.32200",
  "CT-BT-004": "AF.32300",
  "CT-BT-005": "AF.32300",
  "CT-BT-006": "AF.32100",
  "CT-CT-007": "AF.61000",
  "CT-CT-008": "AF.61000",
  "CT-LK-009": "AI.64200",
  "CT-DK-010": "AI.61120",
  "CT-DK-011": "AI.52200",

  // HVAC
  "MEP-OG-001": "BB.60000",
  "MEP-OG-003": "BB.60000",
  "MEP-OG-004": "BB.81000",
  "MEP-OG-005": "BB.81000",
  "MEP-OG-006": "BB.82000",
  "MEP-TB-007": "BA.11000 / BA.12000",
  "MEP-BC-008": "BC.11000 / BC.12000",
  "MEP-BC-009": "BC.11000 / BC.12000",
  "MEP-OG-010": "BB.60000",
  "MEP-PK-011": "BB.82000",

  // Cấp thoát nước và PCCC
  "MEP-ON-002": "BB.30000–BB.50000",
  "MEP-ON-012": "BB.40000",
  "MEP-ON-013": "BB.70000",
  "MEP-ON-014": "BB.85000–BB.88000",
  "MEP-BC-015": "BC.13000",
  "MEP-TB-016": "BB.91100–BB.92200",
  "MEP-ON-017": "BB.30000–BB.50000",
  "PCCC-SP-001": "BD.40000",
  "PCCC-FA-002": "BD.41100",
  "PCCC-TB-003": "BD.41000",

  // Điện và ELV
  "MEP-CD-001": "BA.14000",
  "MEP-CD-002": "BA.15000",
  "MEP-MC-003": "BA.14000",
  "MEP-MC-004": "BA.15000",
  "MEP-DB-005": "BA.18000",
  "MEP-TB-006": "BA.17000 / BA.18000",
  "MEP-CS-007": "BA.13000",
  "MEP-CS-008": "BA.17000",
  "MEP-ELV-009": "BD.42000",
  "MEP-ELV-010": "BD.42000",
  "MEP-ELV-011": "BD.42000",
  "MEP-ELV-012": "BD.42000",
  "MEP-ELV-013": "BD.42000",
  "MEP-DD-014": "BA.16000",
  "MEP-MC-015": "BA.14000",
};

const rule = (
  category: string,
  categoryLabel: string,
  parameterName: string,
  workCode: string,
  workName: string,
  discipline: string,
  formula: DefaultQsRule["formula"],
  formulaLabel: string,
  unit: string,
  priority: number,
  options: Partial<Pick<
    DefaultQsRule,
    | "familyPattern"
    | "typePattern"
    | "systemCode"
    | "systemName"
    | "matchParameterNames"
    | "matchParameterValues"
    | "normCode"
  >> = {},
): DefaultQsRule => ({
  category,
  categoryLabel,
  parameterName,
  workCode,
  ...options,
  normCode: options.normCode || NORM_CODE_BY_WORK_CODE[workCode],
  workName,
  discipline,
  formula,
  formulaLabel,
  unit,
  factor: 1,
  priority,
});

const BASE_QS_RULES: DefaultQsRule[] = [
  // Kiến trúc
  rule("OST_Walls", "Walls", "HOST_AREA_COMPUTED", "KT-TX-001", "Tường xây và vách kiến trúc", "Kiến trúc", "value", "Diện tích tường", "m²", 100),
  rule("OST_Walls", "Walls", "HOST_AREA_COMPUTED", "KT-TR-002", "Hoàn thiện bề mặt tường", "Kiến trúc", "value", "Diện tích hoàn thiện", "m²", 110),
  rule("OST_Floors", "Floors", "HOST_AREA_COMPUTED", "KT-LN-003", "Lớp hoàn thiện sàn", "Kiến trúc", "value", "Diện tích sàn", "m²", 120),
  rule("OST_Ceilings", "Ceilings", "HOST_AREA_COMPUTED", "KT-TRN-004", "Trần hoàn thiện", "Kiến trúc", "value", "Diện tích trần", "m²", 130),
  rule("OST_Roofs", "Roofs", "HOST_AREA_COMPUTED", "KT-MAI-005", "Mái và lớp hoàn thiện mái", "Kiến trúc", "value", "Diện tích mái", "m²", 140),
  rule("OST_Doors", "Doors", "__COUNT__", "KT-CC-006", "Cửa đi", "Kiến trúc", "count", "Đếm cấu kiện", "cái", 150),
  rule("OST_Windows", "Windows", "__COUNT__", "KT-CC-007", "Cửa sổ", "Kiến trúc", "count", "Đếm cấu kiện", "cái", 160),
  rule("OST_CurtainWallPanels", "Curtain Panels", "HOST_AREA_COMPUTED", "KT-MK-008", "Tấm vách kính", "Kiến trúc", "value", "Diện tích tấm", "m²", 170),
  rule("OST_CurtainWallMullions", "Curtain Wall Mullions", "CURVE_ELEM_LENGTH", "KT-MK-009", "Thanh đố vách kính", "Kiến trúc", "value", "Tổng chiều dài", "m", 180),
  rule("OST_Railings", "Railings", "CURVE_ELEM_LENGTH", "KT-LC-010", "Lan can và tay vịn", "Kiến trúc", "value", "Tổng chiều dài", "m", 190),
  rule("OST_Stairs", "Stairs", "__COUNT__", "KT-CT-011", "Cầu thang hoàn thiện", "Kiến trúc", "count", "Đếm cấu kiện", "bộ", 200),
  rule("OST_Ramps", "Ramps", "HOST_AREA_COMPUTED", "KT-DD-012", "Đường dốc", "Kiến trúc", "value", "Diện tích", "m²", 210),
  rule("OST_Rooms", "Rooms", "ROOM_AREA", "KT-PH-013", "Diện tích sử dụng phòng", "Kiến trúc", "value", "Diện tích phòng", "m²", 220),
  rule("OST_Furniture", "Furniture", "__COUNT__", "KT-NT-014", "Đồ nội thất rời", "Kiến trúc", "count", "Đếm cấu kiện", "cái", 230),
  rule("OST_Casework", "Casework", "__COUNT__", "KT-NT-015", "Đồ gỗ và tủ cố định", "Kiến trúc", "count", "Đếm cấu kiện", "cái", 240),
  rule("OST_Planting", "Planting", "__COUNT__", "KT-CQ-016", "Cây xanh cảnh quan", "Kiến trúc", "count", "Đếm cấu kiện", "cây", 250),

  // Kết cấu
  rule("OST_StructuralFoundation", "Structural Foundations", "HOST_VOLUME_COMPUTED", "CT-BT-001", "Bê tông móng", "Kết cấu", "value", "Thể tích bê tông", "m³", 300),
  rule("OST_Rebar", "Structural Rebar", "REBAR_ELEM_TOTAL_LENGTH", "CT-CT-002", "Cốt thép kết cấu", "Kết cấu", "rebar_weight_ton", "Khối lượng thép", "tấn", 310),
  rule("OST_StructuralColumns", "Structural Columns", "HOST_VOLUME_COMPUTED", "CT-BT-003", "Bê tông cột kết cấu", "Kết cấu", "value", "Thể tích bê tông", "m³", 320),
  rule("OST_StructuralFraming", "Structural Framing", "HOST_VOLUME_COMPUTED", "CT-BT-004", "Bê tông dầm và khung", "Kết cấu", "value", "Thể tích bê tông", "m³", 330),
  rule("OST_Floors", "Floors", "HOST_VOLUME_COMPUTED", "CT-BT-005", "Bê tông sàn kết cấu", "Kết cấu", "value", "Thể tích bê tông", "m³", 340),
  rule("OST_Walls", "Walls", "HOST_VOLUME_COMPUTED", "CT-BT-006", "Bê tông vách kết cấu", "Kết cấu", "value", "Thể tích bê tông", "m³", 350),
  rule("OST_AreaRein", "Structural Area Reinforcement", "REBAR_VOLUME", "CT-CT-007", "Cốt thép gia cường theo vùng", "Kết cấu", "rebar_weight_ton", "Khối lượng thép", "tấn", 360),
  rule("OST_FabricReinforcement", "Structural Fabric Reinforcement", "REBAR_VOLUME", "CT-CT-008", "Lưới thép hàn", "Kết cấu", "rebar_weight_ton", "Khối lượng thép", "tấn", 370),
  rule("OST_StructuralConnections", "Structural Connections", "__COUNT__", "CT-LK-009", "Liên kết kết cấu", "Kết cấu", "count", "Đếm cấu kiện", "cái", 380),
  rule("OST_StructuralTruss", "Structural Trusses", "__COUNT__", "CT-DK-010", "Dàn kết cấu", "Kết cấu", "count", "Đếm cấu kiện", "bộ", 390),
  rule("OST_StructuralStiffener", "Structural Stiffeners", "HOST_VOLUME_COMPUTED", "CT-DK-011", "Bản tăng cứng kết cấu", "Kết cấu", "value", "Thể tích", "m³", 400),

  // HVAC
  rule("OST_DuctCurves", "Ducts", "RBS_CURVE_SURFACE_AREA", "MEP-OG-001", "Ống gió", "HVAC", "value", "Diện tích bề mặt", "m²", 500),
  rule("OST_FlexDuctCurves", "Flex Ducts", "CURVE_ELEM_LENGTH", "MEP-OG-003", "Ống gió mềm", "HVAC", "value", "Tổng chiều dài", "m", 510),
  rule("OST_DuctFitting", "Duct Fittings", "__COUNT__", "MEP-OG-004", "Phụ kiện nối ống gió", "HVAC", "count", "Đếm phụ kiện", "cái", 520),
  rule("OST_DuctAccessory", "Duct Accessories", "__COUNT__", "MEP-OG-005", "Phụ kiện và van gió", "HVAC", "count", "Đếm phụ kiện", "cái", 530),
  rule("OST_DuctTerminal", "Air Terminals", "__COUNT__", "MEP-OG-006", "Miệng gió", "HVAC", "count", "Đếm thiết bị", "cái", 540),
  rule("OST_MechanicalEquipment", "Mechanical Equipment", "__COUNT__", "MEP-TB-007", "Thiết bị cơ khí HVAC", "HVAC", "count", "Đếm thiết bị", "cái", 550),
  rule("OST_DuctInsulations", "Duct Insulations", "RBS_CURVE_SURFACE_AREA", "MEP-BC-008", "Bảo ôn ống gió", "HVAC", "value", "Diện tích bảo ôn", "m²", 560),
  rule("OST_DuctLinings", "Duct Linings", "RBS_CURVE_SURFACE_AREA", "MEP-BC-009", "Lớp lót ống gió", "HVAC", "value", "Diện tích lớp lót", "m²", 570),
  rule("OST_FabricationDuctwork", "MEP Fabrication Ductwork", "RBS_CURVE_SURFACE_AREA", "MEP-OG-010", "Ống gió Fabrication", "HVAC", "value", "Diện tích bề mặt", "m²", 580),
  rule("OST_FabricationHangers", "MEP Fabrication Hangers", "__COUNT__", "MEP-PK-011", "Giá đỡ MEP", "HVAC", "count", "Đếm giá đỡ", "cái", 590),

  // Cấp thoát nước và PCCC
  rule("OST_PipeCurves", "Pipes", "CURVE_ELEM_LENGTH", "MEP-ON-002", "Đường ống MEPF", "Cấp thoát nước", "value", "Tổng chiều dài", "m", 600),
  rule("OST_FlexPipeCurves", "Flex Pipes", "CURVE_ELEM_LENGTH", "MEP-ON-012", "Ống mềm", "Cấp thoát nước", "value", "Tổng chiều dài", "m", 610),
  rule("OST_PipeFitting", "Pipe Fittings", "__COUNT__", "MEP-ON-013", "Phụ kiện nối ống", "Cấp thoát nước", "count", "Đếm phụ kiện", "cái", 620),
  rule("OST_PipeAccessory", "Pipe Accessories", "__COUNT__", "MEP-ON-014", "Van và phụ kiện đường ống", "Cấp thoát nước", "count", "Đếm phụ kiện", "cái", 630),
  rule("OST_PipeInsulations", "Pipe Insulations", "CURVE_ELEM_LENGTH", "MEP-BC-015", "Bảo ôn đường ống", "Cấp thoát nước", "value", "Tổng chiều dài", "m", 640),
  rule("OST_PlumbingFixtures", "Plumbing Fixtures", "__COUNT__", "MEP-TB-016", "Thiết bị vệ sinh", "Cấp thoát nước", "count", "Đếm thiết bị", "cái", 650),
  rule("OST_FabricationPipework", "MEP Fabrication Pipework", "CURVE_ELEM_LENGTH", "MEP-ON-017", "Đường ống Fabrication", "Cấp thoát nước", "value", "Tổng chiều dài", "m", 660),
  rule("OST_Sprinklers", "Sprinklers", "__COUNT__", "PCCC-SP-001", "Đầu phun sprinkler", "PCCC", "count", "Đếm thiết bị", "cái", 670),
  rule("OST_FireAlarmDevices", "Fire Alarm Devices", "__COUNT__", "PCCC-FA-002", "Thiết bị báo cháy", "PCCC", "count", "Đếm thiết bị", "cái", 680),
  rule("OST_SpecialityEquipment", "Specialty Equipment", "__COUNT__", "PCCC-TB-003", "Thiết bị chuyên dụng PCCC", "PCCC", "count", "Đếm thiết bị", "cái", 690),

  // Điện và ELV
  rule("OST_Conduit", "Conduits", "CURVE_ELEM_LENGTH", "MEP-CD-001", "Ống luồn dây điện", "Điện", "value", "Tổng chiều dài", "m", 700),
  rule("OST_ConduitFitting", "Conduit Fittings", "__COUNT__", "MEP-CD-002", "Phụ kiện ống luồn dây", "Điện", "count", "Đếm phụ kiện", "cái", 710),
  rule("OST_CableTray", "Cable Trays", "CURVE_ELEM_LENGTH", "MEP-MC-003", "Máng cáp và thang cáp", "Điện", "value", "Tổng chiều dài", "m", 720),
  rule("OST_CableTrayFitting", "Cable Tray Fittings", "__COUNT__", "MEP-MC-004", "Phụ kiện máng cáp", "Điện", "count", "Đếm phụ kiện", "cái", 730),
  rule("OST_ElectricalEquipment", "Electrical Equipment", "__COUNT__", "MEP-DB-005", "Tủ và thiết bị điện", "Điện", "count", "Đếm thiết bị", "cái", 740),
  rule("OST_ElectricalFixtures", "Electrical Fixtures", "__COUNT__", "MEP-TB-006", "Thiết bị điện", "Điện", "count", "Đếm thiết bị", "cái", 750),
  rule("OST_LightingFixtures", "Lighting Fixtures", "__COUNT__", "MEP-CS-007", "Bộ đèn chiếu sáng", "Điện", "count", "Đếm bộ đèn", "bộ", 760),
  rule("OST_LightingDevices", "Lighting Devices", "__COUNT__", "MEP-CS-008", "Công tắc và thiết bị điều khiển đèn", "Điện", "count", "Đếm thiết bị", "cái", 770),
  rule("OST_DataDevices", "Data Devices", "__COUNT__", "MEP-ELV-009", "Thiết bị mạng dữ liệu", "Điện", "count", "Đếm thiết bị", "cái", 780),
  rule("OST_CommunicationDevices", "Communication Devices", "__COUNT__", "MEP-ELV-010", "Thiết bị thông tin liên lạc", "Điện", "count", "Đếm thiết bị", "cái", 790),
  rule("OST_SecurityDevices", "Security Devices", "__COUNT__", "MEP-ELV-011", "Thiết bị an ninh", "Điện", "count", "Đếm thiết bị", "cái", 800),
  rule("OST_TelephoneDevices", "Telephone Devices", "__COUNT__", "MEP-ELV-012", "Thiết bị điện thoại", "Điện", "count", "Đếm thiết bị", "cái", 810),
  rule("OST_NurseCallDevices", "Nurse Call Devices", "__COUNT__", "MEP-ELV-013", "Thiết bị gọi y tá", "Điện", "count", "Đếm thiết bị", "cái", 820),
  rule("OST_Wire", "Wires", "CURVE_ELEM_LENGTH", "MEP-DD-014", "Dây dẫn điện", "Điện", "value", "Tổng chiều dài", "m", 830),
  rule("OST_FabricationContainment", "MEP Fabrication Containment", "CURVE_ELEM_LENGTH", "MEP-MC-015", "Hệ giá đỡ và tuyến cáp Fabrication", "Điện", "value", "Tổng chiều dài", "m", 840),
];

type SystemRuleTemplate = {
  kind: TechnicalSystem["kind"];
  category: string;
  categoryLabel: string;
  parameterName: string;
  codePrefix: string;
  workPrefix: string;
  formula: DefaultQsRule["formula"];
  formulaLabel: string;
  unit: string;
  normCode: (technicalSystem: TechnicalSystem) => string;
};

const AIR_SYSTEM_RULE_TEMPLATES: SystemRuleTemplate[] = [
  { kind: "air", category: "OST_DuctCurves", categoryLabel: "Ducts", parameterName: "RBS_CURVE_SURFACE_AREA", codePrefix: "MEP-OG", workPrefix: "Ống gió", formula: "value", formulaLabel: "Diện tích bề mặt", unit: "m²", normCode: (item) => item.normGroup },
  { kind: "air", category: "OST_DuctFitting", categoryLabel: "Duct Fittings", parameterName: "__COUNT__", codePrefix: "MEP-PK-OG", workPrefix: "Phụ kiện ống gió", formula: "count", formulaLabel: "Đếm phụ kiện", unit: "cái", normCode: () => "BB.81000" },
  { kind: "air", category: "OST_DuctAccessory", categoryLabel: "Duct Accessories", parameterName: "__COUNT__", codePrefix: "MEP-VG", workPrefix: "Van và phụ kiện gió", formula: "count", formulaLabel: "Đếm phụ kiện", unit: "cái", normCode: () => "BB.81000" },
  { kind: "air", category: "OST_DuctTerminal", categoryLabel: "Air Terminals", parameterName: "__COUNT__", codePrefix: "MEP-MG", workPrefix: "Miệng gió", formula: "count", formulaLabel: "Đếm thiết bị", unit: "cái", normCode: () => "BB.82000" },
];

const PIPE_SYSTEM_RULE_TEMPLATES: SystemRuleTemplate[] = [
  { kind: "pipe", category: "OST_PipeCurves", categoryLabel: "Pipes", parameterName: "CURVE_ELEM_LENGTH", codePrefix: "MEP-ON", workPrefix: "Đường ống", formula: "value", formulaLabel: "Tổng chiều dài", unit: "m", normCode: (item) => item.normGroup },
  { kind: "pipe", category: "OST_PipeFitting", categoryLabel: "Pipe Fittings", parameterName: "__COUNT__", codePrefix: "MEP-PK-ON", workPrefix: "Phụ kiện nối ống", formula: "count", formulaLabel: "Đếm phụ kiện", unit: "cái", normCode: (item) => item.discipline === "PCCC" && item.code !== "FDS" ? item.normGroup : "BB.70000" },
  { kind: "pipe", category: "OST_PipeAccessory", categoryLabel: "Pipe Accessories", parameterName: "__COUNT__", codePrefix: "MEP-VAN", workPrefix: "Van và phụ kiện đường ống", formula: "count", formulaLabel: "Đếm phụ kiện", unit: "cái", normCode: (item) => item.discipline === "PCCC" && item.code !== "FDS" ? item.normGroup : "BB.85000–BB.88000" },
];

const ELECTRICAL_SYSTEM_RULE_TEMPLATES: SystemRuleTemplate[] = [
  { kind: "electrical", category: "OST_CableTray", categoryLabel: "Cable Trays", parameterName: "CURVE_ELEM_LENGTH", codePrefix: "MEP-MC", workPrefix: "Máng cáp và thang cáp", formula: "value", formulaLabel: "Tổng chiều dài", unit: "m", normCode: (item) => item.normGroup },
  { kind: "electrical", category: "OST_CableTrayFitting", categoryLabel: "Cable Tray Fittings", parameterName: "__COUNT__", codePrefix: "MEP-PMC", workPrefix: "Phụ kiện máng cáp", formula: "count", formulaLabel: "Đếm phụ kiện", unit: "cái", normCode: (item) => ["ELV", "FA"].includes(item.code) ? item.normGroup : "BA.15000" },
  { kind: "electrical", category: "OST_Conduit", categoryLabel: "Conduits", parameterName: "CURVE_ELEM_LENGTH", codePrefix: "MEP-CD", workPrefix: "Ống luồn dây điện", formula: "value", formulaLabel: "Tổng chiều dài", unit: "m", normCode: (item) => item.normGroup },
  { kind: "electrical", category: "OST_ConduitFitting", categoryLabel: "Conduit Fittings", parameterName: "__COUNT__", codePrefix: "MEP-PCD", workPrefix: "Phụ kiện ống luồn dây", formula: "count", formulaLabel: "Đếm phụ kiện", unit: "cái", normCode: (item) => ["ELV", "FA"].includes(item.code) ? item.normGroup : "BA.15000" },
];

const SYSTEM_RULE_TEMPLATES = [
  ...AIR_SYSTEM_RULE_TEMPLATES,
  ...PIPE_SYSTEM_RULE_TEMPLATES,
  ...ELECTRICAL_SYSTEM_RULE_TEMPLATES,
];

const SYSTEM_SPECIFIC_QS_RULES: DefaultQsRule[] = TECHNICAL_SYSTEMS.flatMap(
  (technicalSystem, systemIndex) =>
    SYSTEM_RULE_TEMPLATES
      .filter((template) => template.kind === technicalSystem.kind)
      .map((template, templateIndex) =>
        rule(
          template.category,
          template.categoryLabel,
          template.parameterName,
          `${template.codePrefix}-${technicalSystem.code}`,
          `${template.workPrefix} · ${technicalSystem.name}`,
          technicalSystem.discipline,
          template.formula,
          template.formulaLabel,
          template.unit,
          2_000 + systemIndex * 10 + templateIndex,
          {
            normCode: template.normCode(technicalSystem),
            systemCode: technicalSystem.code,
            systemName: technicalSystem.name,
            matchParameterNames: SYSTEM_PARAMETER_ALIASES.join("|"),
            matchParameterValues: technicalSystem.matchValues.join("|"),
          },
        ),
      ),
);

export const DEFAULT_QS_RULES: DefaultQsRule[] = [
  ...BASE_QS_RULES,
  ...SYSTEM_SPECIFIC_QS_RULES,
];

export const CATEGORY_LABELS: Record<string, string[]> = Object.fromEntries(
  DEFAULT_QS_RULES.map((item) => [item.category, [item.categoryLabel]]),
);

export const CATEGORY_KEY_BY_LABEL: Record<string, string> = Object.fromEntries(
  DEFAULT_QS_RULES.map((item) => [item.categoryLabel, item.category]),
);

export function categoryLabel(category: string) {
  return CATEGORY_LABELS[category]?.[0] || category;
}
