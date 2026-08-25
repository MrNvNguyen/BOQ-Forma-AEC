"use client";

import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cloud,
  Database,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderUp,
  Link2,
  Layers3,
  ListFilter,
  LoaderCircle,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { ChangeEvent, DragEvent, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  CATEGORY_KEY_BY_LABEL,
  DEFAULT_QS_RULES,
  categoryLabel,
} from "../lib/default-qs-rules";
import {
  BOQ_FILTER_FIELD_LABELS,
  BOQ_FILTER_OPERATOR_LABELS,
  boqFilterFieldValue,
  filterBoqRows,
  type BoqFilterAction,
  type BoqFilterField,
  type BoqFilterOperator,
  type BoqFilterRule,
} from "../lib/boq-filtering";
import {
  identifierTraceLength,
  identifiersForExcelCell,
  uniqueExcelIdentifiers,
} from "../lib/boq-excel";
import {
  groupBoqRows,
  type BoqGroupingMode,
} from "../lib/boq-grouping";
import {
  formulaModeFromText,
  mappingRulesExcelFileName,
  mappingRulesToExcelRows,
  mergeImportedMappingRules,
  MAPPING_RULE_SHEET_NAME,
  parseMappingRuleExcelRows,
  technicalSystemsToExcelRows,
  type MappingRuleExportInput,
} from "../lib/rule-excel";
import { JOB_API_CONTRACT_VERSION } from "../lib/job-contract";
import {
  ACTIVE_JOB_STORAGE_KEY,
  JOB_STALL_TIMEOUT_MS,
  MAX_CONSECUTIVE_JOB_STATUS_FAILURES,
  jobProgressSignature,
  jobStatusRetryDelayMs,
  parseActiveJobCheckpoint,
  type ActiveJobCheckpoint,
} from "../lib/job-resume";
import {
  canProcessRevitVersion,
  classifyRevitVersion,
  detectRevitVersion,
  revitCompatibilityLabel,
  type RevitCompatibility,
} from "../lib/revit-version";
import {
  SYSTEM_PARAMETER_ALIASES,
  TECHNICAL_SYSTEMS,
  TECHNICAL_SYSTEM_BY_CODE,
  systemRgbCss,
} from "../lib/technical-systems";

type Rule = {
  id: string;
  category: string;
  categoryKey: string;
  code: string;
  normCode: string;
  workItem: string;
  source: string;
  formula: string;
  formulaMode: string;
  unit: string;
  discipline: string;
  familyPattern?: string | null;
  typePattern?: string | null;
  systemCode?: string | null;
  systemName?: string | null;
  matchParameterNames?: string | null;
  matchParameterValues?: string | null;
  priority: number;
};

type BoqRow = {
  id: number;
  code: string;
  normCode?: string;
  workItem: string;
  discipline:
    | "Kết cấu"
    | "Kiến trúc"
    | "MEP"
    | "HVAC"
    | "Điện"
    | "Cấp thoát nước"
    | "PCCC";
  unit: string;
  quantity: number;
  elementCount: number;
  source: string;
  systemCode?: string;
  systemName?: string;
  sourceSystem?: string;
  scheduleType?: string;
  material?: string;
  elementIds?: string[];
  externalIds?: string[];
  status: "Đã ánh xạ" | "Cần xác nhận thông số" | "Cần kiểm tra";
  level?: string;
  zone?: string;
  elementType?: string;
  dimensions?: string;
  dimensionParameters?: {
    size?: string;
    width?: string;
    height?: string;
    depth?: string;
    diameter?: string;
    thickness?: string;
    length?: string;
  };
  description?: string;
};

type ModelInput = {
  id: string;
  file: File;
  discipline: BoqRow["discipline"];
  revitVersion: number | null;
  compatibility: RevitCompatibility;
};

type SourceMode = "forma" | "aps";
type FormaInputMode = "existing" | "upload";

type FormaHub = {
  id: string;
  name: string;
  dataManagementHubId: string | null;
  region: string;
};

type FormaProject = {
  id: string;
  name: string;
  dataManagementProjectId: string | null;
};

type FormaModel = {
  id: string;
  name: string;
  fileUrn: string | null;
  fileVersionUrn: string | null;
};

type FormaFolder = { id: string; name: string };

const BOQ_TABLE_PAGE_SIZE = 200;

type BoqFilterDraft = Omit<BoqFilterRule, "id">;

const boqFilterFieldOptions = Object.entries(
  BOQ_FILTER_FIELD_LABELS,
) as Array<[BoqFilterField, string]>;

const boqFilterOperatorOptions = Object.entries(
  BOQ_FILTER_OPERATOR_LABELS,
) as Array<[BoqFilterOperator, string]>;

const valueLessFilterOperators = new Set<BoqFilterOperator>([
  "is-empty",
  "is-not-empty",
]);

type ApiUploadBatch = {
  uploadKey: string;
  urls: string[];
  partSize: number;
  totalParts: number;
  firstPart: number;
  nextPart: number | null;
};

const initialRules: Rule[] = DEFAULT_QS_RULES.map((item) => ({
  id: `default-${item.workCode}`,
  category: item.categoryLabel,
  categoryKey: item.category,
  code: item.workCode,
  normCode: item.normCode,
  workItem: item.workName,
  source: item.parameterName,
  formula: item.formulaLabel,
  formulaMode: item.formula,
  unit: item.unit,
  discipline: item.discipline,
  familyPattern: item.familyPattern || null,
  typePattern: item.typePattern || null,
  systemCode: item.systemCode || null,
  systemName: item.systemName || null,
  matchParameterNames: item.matchParameterNames || null,
  matchParameterValues: item.matchParameterValues || null,
  priority: item.priority,
}));

const sampleBoq: BoqRow[] = [
  { id: 1, code: "CT-BT-001", normCode: "AF.31000", workItem: "Bê tông móng, mác 300", discipline: "Kết cấu", unit: "m³", quantity: 128.45, elementCount: 42, source: "Structural Foundations", status: "Cần xác nhận thông số", level: "Tầng hầm B1", elementType: "Móng đơn 1800x1800x600", dimensions: "W 1800 mm × L 1800 mm × T 600 mm", description: "Móng đơn bê tông cốt thép" },
  { id: 2, code: "CT-CT-002", normCode: "AF.61000", workItem: "Cốt thép kết cấu", discipline: "Kết cấu", unit: "tấn", quantity: 18.762, elementCount: 2846, source: "Structural Rebar", status: "Cần xác nhận thông số", level: "Tầng hầm B1", elementType: "CB400-V Ø16", dimensions: "Ø 16 mm", description: "Thép CB400-V" },
  { id: 3, code: "CT-BT-003", normCode: "AF.32200", workItem: "Bê tông cột kết cấu", discipline: "Kết cấu", unit: "m³", quantity: 935.2, elementCount: 186, source: "Structural Columns", status: "Cần xác nhận thông số", level: "Tầng 01", elementType: "Cột 600x800", dimensions: "W 600 mm × H 800 mm", description: "Cột bê tông cốt thép" },
  { id: 4, code: "KT-TX-001", normCode: "AE.82000", workItem: "Xây tường gạch dày 100 mm", discipline: "Kiến trúc", unit: "m²", quantity: 1824.76, elementCount: 617, source: "Walls", status: "Cần xác nhận thông số", level: "Tầng 02", elementType: "Basic Wall 100", dimensions: "T 100 mm", description: "Tường gạch không nung" },
  { id: 5, code: "KT-TR-002", normCode: "AK.21000", workItem: "Trát tường trong nhà", discipline: "Kiến trúc", unit: "m²", quantity: 3548.2, elementCount: 617, source: "Walls", status: "Cần xác nhận thông số", level: "Tầng 02", elementType: "Finish Wall 15", dimensions: "T 15 mm", description: "Trát vữa xi măng" },
  { id: 6, code: "KT-LN-003", normCode: "AK.51000", workItem: "Lát nền gạch hoàn thiện", discipline: "Kiến trúc", unit: "m²", quantity: 2210.55, elementCount: 134, source: "Floors", status: "Cần xác nhận thông số", level: "Tầng 03", elementType: "Floor Finish 600x600", dimensions: "600 × 600 mm", description: "Gạch porcelain hoàn thiện" },
  { id: 7, code: "MEP-OG-SAD", normCode: "BB.60000", workItem: "Ống gió · Hệ ống gió cấp", discipline: "HVAC", unit: "m²", quantity: 680.45, elementCount: 428, source: "Ducts", systemCode: "SAD", systemName: "Hệ ống gió cấp", sourceSystem: "Supply Air", scheduleType: "Rectangular Duct", material: "Galvanized Steel", elementIds: ["810421", "810422"], status: "Cần xác nhận thông số", level: "Tầng 04", elementType: "Supply Air 600x400", dimensions: "600 × 400 mm", description: "Ống gió cấp" },
  { id: 8, code: "MEP-ON-CWS", normCode: "BB.30000–BB.50000", workItem: "Đường ống · Hệ cấp nước lạnh sinh hoạt", discipline: "Cấp thoát nước", unit: "m", quantity: 820.3, elementCount: 731, source: "Pipes", systemCode: "CWS", systemName: "Hệ cấp nước lạnh sinh hoạt", sourceSystem: "Domestic Cold Water", scheduleType: "PPR PN20", material: "PPR", elementIds: ["920151", "920152"], status: "Cần xác nhận thông số", level: "Tầng 04", elementType: "PPR DN50", dimensions: "Ø 50 mm", description: "Ống cấp nước lạnh" },
];

const processingStages = [
  "Kiểm tra phiên bản file Revit",
  "Đọc Category, Type và Parameter",
  "Tính khối lượng hình học",
  "Áp mã công tác và quy tắc QS",
  "Tổng hợp bảng BOQ",
];

const boqDisciplines: BoqRow["discipline"][] = [
  "Kiến trúc",
  "Kết cấu",
  "HVAC",
  "Cấp thoát nước",
  "PCCC",
  "Điện",
  "MEP",
];

const ruleDisciplineOptions = [
  "Tất cả",
  "Kiến trúc",
  "Kết cấu",
  "HVAC",
  "Cấp thoát nước",
  "PCCC",
  "Điện",
] as const;

const groupingOptions: Array<{ value: BoqGroupingMode; label: string }> = [
  { value: "level-type", label: "Mã công tác + Tầng + Type" },
  { value: "level", label: "Mã công tác + Tầng" },
  { value: "type", label: "Mã công tác + Type" },
  { value: "detail", label: "Chi tiết: Tầng + Type + Kích thước" },
  { value: "code", label: "Chỉ mã công tác" },
];

function groupingModeLabel(mode: BoqGroupingMode) {
  return groupingOptions.find((option) => option.value === mode)?.label || mode;
}

function componentFilterActionLabel(action: BoqFilterAction) {
  return action === "exclude" ? "Loại bỏ" : "Chỉ giữ";
}

function componentFilterRuleLabel(filter: BoqFilterRule) {
  const field = BOQ_FILTER_FIELD_LABELS[filter.field];
  const operator = BOQ_FILTER_OPERATOR_LABELS[filter.operator];
  return valueLessFilterOperators.has(filter.operator)
    ? `${componentFilterActionLabel(filter.action)} · ${field} · ${operator}`
    : `${componentFilterActionLabel(filter.action)} · ${field} · ${operator} “${filter.value}”`;
}

function createComponentFilterId() {
  return `boq-filter-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

async function readApiFailure(response: Response) {
  const payload = (await response.json().catch(() => null)) as
    | { error?: { code?: string; message?: string } }
    | null;
  return {
    code: payload?.error?.code || "REQUEST_FAILED",
    message: payload?.error?.message || `Yêu cầu thất bại (${response.status}).`,
  };
}

async function readApiError(response: Response) {
  return (await readApiFailure(response)).message;
}

function reloadOnceForContractMismatch() {
  const key = `bim-boq-contract-reload-${JOB_API_CONTRACT_VERSION}`;
  if (window.sessionStorage.getItem(key) === "1") return false;
  window.sessionStorage.setItem(key, "1");
  window.location.reload();
  return true;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    minimumFractionDigits: value < 100 ? 3 : 2,
    maximumFractionDigits: 3,
  }).format(value);
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 MB";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3);
  return `${(bytes / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`;
}

function inferDiscipline(fileName: string): BoqRow["discipline"] {
  const upper = fileName.toUpperCase();
  if (upper.includes("-AA-") || upper.includes("-AR-") || upper.includes("ARCH")) return "Kiến trúc";
  if (upper.includes("-ES-") || upper.includes("-ST-") || upper.includes("STR")) return "Kết cấu";
  return "MEP";
}

function ruleSetLabel(ruleSet: string) {
  if (ruleSet === "tt38-2026-v1") return "TT 38/2026/TT-BXD — mã nhóm tự động";
  if (ruleSet === "project-pdf-v1") return "Định mức dự án — tùy chỉnh";
  return "Quy tắc doanh nghiệp — tùy chỉnh";
}

export default function Home() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ruleImportInputRef = useRef<HTMLInputElement>(null);
  const componentFilterRef = useRef<HTMLDivElement>(null);
  const [models, setModels] = useState<ModelInput[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [rules, setRules] = useState<Rule[]>(initialRules);
  const [processing, setProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState(0);
  const [hasResult, setHasResult] = useState(false);
  const [boqRows, setBoqRows] = useState<BoqRow[]>(sampleBoq);
  const [resultElementCount, setResultElementCount] = useState(5601);
  const [apsConfigured, setApsConfigured] = useState(false);
  const [formaConfigured, setFormaConfigured] = useState(false);
  const [autodeskConnected, setAutodeskConnected] = useState(false);
  const [sourceMode, setSourceMode] = useState<SourceMode>("forma");
  const [formaInputMode, setFormaInputMode] = useState<FormaInputMode>("existing");
  const [aecRegion, setAecRegion] = useState("AUS");
  const [formaHubs, setFormaHubs] = useState<FormaHub[]>([]);
  const [formaProjects, setFormaProjects] = useState<FormaProject[]>([]);
  const [formaModels, setFormaModels] = useState<FormaModel[]>([]);
  const [formaFolders, setFormaFolders] = useState<FormaFolder[]>([]);
  const [selectedFormaHubId, setSelectedFormaHubId] = useState("");
  const [selectedFormaProjectId, setSelectedFormaProjectId] = useState("");
  const [selectedFormaModelId, setSelectedFormaModelId] = useState("");
  const [selectedFormaFolderId, setSelectedFormaFolderId] = useState("");
  const [formaDiscipline, setFormaDiscipline] = useState<ModelInput["discipline"]>("Kiến trúc");
  const [formaLoading, setFormaLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentModel, setCurrentModel] = useState("");
  const [ruleSet, setRuleSet] = useState("tt38-2026-v1");
  const [groupingMode, setGroupingMode] = useState<BoqGroupingMode>("level-type");
  const [query, setQuery] = useState("");
  const [discipline, setDiscipline] = useState("Tất cả bộ môn");
  const [ruleDiscipline, setRuleDiscipline] = useState("Tất cả");
  const [showAllRules, setShowAllRules] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultNotice, setResultNotice] = useState<string | null>(null);
  const [excelExportStatus, setExcelExportStatus] = useState<
    "idle" | "working" | "success" | "error"
  >("idle");
  const [excelExportMessage, setExcelExportMessage] = useState<string | null>(null);
  const [ruleExportStatus, setRuleExportStatus] = useState<
    "idle" | "working" | "success" | "error"
  >("idle");
  const [ruleExportMessage, setRuleExportMessage] = useState<string | null>(null);
  const [inspectingVersions, setInspectingVersions] = useState(false);
  const [showVersionWarning, setShowVersionWarning] = useState(false);
  const [resultPage, setResultPage] = useState(1);
  const [componentFilterOpen, setComponentFilterOpen] = useState(false);
  const [componentFilters, setComponentFilters] = useState<BoqFilterRule[]>([]);
  const [activeJobCheckpoint, setActiveJobCheckpoint] =
    useState<ActiveJobCheckpoint | null>(null);
  const activePollJobIdRef = useRef<string | null>(null);
  const [componentFilterDraft, setComponentFilterDraft] = useState<BoqFilterDraft>({
    action: "exclude",
    field: "source",
    operator: "contains",
    value: "",
  });

  const sourceBoqRowsAfterFilters = useMemo(
    () => filterBoqRows(boqRows, componentFilters),
    [boqRows, componentFilters],
  );
  const groupedBoqRows = useMemo(
    () => groupBoqRows(sourceBoqRowsAfterFilters, groupingMode),
    [sourceBoqRowsAfterFilters, groupingMode],
  );
  const excludedSourceRowCount = boqRows.length - sourceBoqRowsAfterFilters.length;
  const excludedElementCount = useMemo(() => {
    const total = boqRows.reduce((sum, row) => sum + row.elementCount, 0);
    const included = sourceBoqRowsAfterFilters.reduce(
      (sum, row) => sum + row.elementCount,
      0,
    );
    return Math.max(0, total - included);
  }, [boqRows, sourceBoqRowsAfterFilters]);
  const componentFilterValueOptions = useMemo(
    () =>
      [...new Set(
        boqRows
          .map((row) => boqFilterFieldValue(row, componentFilterDraft.field))
          .filter(Boolean),
      )]
        .sort((a, b) => a.localeCompare(b, "vi"))
        .slice(0, 150),
    [boqRows, componentFilterDraft.field],
  );

  const filteredBoq = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi");
    return groupedBoqRows.filter((row) => {
      const matchesDiscipline = discipline === "Tất cả bộ môn" || row.discipline === discipline;
      const matchesQuery = !normalized || `${row.code} ${row.normCode || ""} ${row.workItem} ${row.source} ${row.systemCode || ""} ${row.systemName || ""} ${row.sourceSystem || ""} ${row.scheduleType || ""} ${row.material || ""} ${(row.elementIds || []).join(" ")} ${(row.externalIds || []).join(" ")} ${row.level || ""} ${row.elementType || ""} ${row.zone || ""} ${row.dimensions || ""} ${row.description || ""}`.toLocaleLowerCase("vi").includes(normalized);
      return matchesDiscipline && matchesQuery;
    });
  }, [discipline, groupedBoqRows, query]);

  const resultPageCount = Math.max(
    1,
    Math.ceil(filteredBoq.length / BOQ_TABLE_PAGE_SIZE),
  );
  const safeResultPage = Math.min(resultPage, resultPageCount);
  const visibleBoq = useMemo(() => {
    const start = (safeResultPage - 1) * BOQ_TABLE_PAGE_SIZE;
    return filteredBoq.slice(start, start + BOQ_TABLE_PAGE_SIZE);
  }, [filteredBoq, safeResultPage]);

  const componentFilterNeedsValue = !valueLessFilterOperators.has(
    componentFilterDraft.operator,
  );
  const canAddComponentFilter =
    !componentFilterNeedsValue || Boolean(componentFilterDraft.value.trim());

  const addComponentFilter = () => {
    if (!canAddComponentFilter) return;
    setComponentFilters((current) => [
      ...current,
      {
        ...componentFilterDraft,
        id: createComponentFilterId(),
        value: componentFilterNeedsValue
          ? componentFilterDraft.value.trim()
          : "",
      },
    ]);
    setComponentFilterDraft((current) => ({ ...current, value: "" }));
    setResultPage(1);
  };

  const removeComponentFilter = (filterId: string) => {
    setComponentFilters((current) =>
      current.filter((filter) => filter.id !== filterId),
    );
    setResultPage(1);
  };

  const clearComponentFilters = () => {
    setComponentFilters([]);
    setResultPage(1);
  };

  useEffect(() => {
    let active = true;
    const checkpoint = parseActiveJobCheckpoint(
      window.localStorage.getItem(ACTIVE_JOB_STORAGE_KEY),
    );
    if (checkpoint) {
      queueMicrotask(() => {
        if (active) setActiveJobCheckpoint(checkpoint);
      });
    } else {
      window.localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!componentFilterOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (
        componentFilterRef.current &&
        !componentFilterRef.current.contains(event.target as Node)
      ) {
        setComponentFilterOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setComponentFilterOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [componentFilterOpen]);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((response) => response.json() as Promise<{
        apsConfigured?: boolean;
        formaConfigured?: boolean;
        clientContractVersion?: number;
      }>)
      .then((health) => {
        if (!active) return;
        if (health.clientContractVersion !== JOB_API_CONTRACT_VERSION) {
          if (!reloadOnceForContractMismatch()) {
            setError(
              "Ứng dụng vừa được cập nhật. Vui lòng nhấn Ctrl+F5 để tải lại trang trước khi phân tích.",
            );
          }
          return;
        }
        setApsConfigured(Boolean(health.apsConfigured));
        setFormaConfigured(Boolean(health.formaConfigured));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/autodesk/status", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await readApiError(response));
        return response.json() as Promise<{ connected?: boolean; configured?: boolean }>;
      })
      .then((status) => {
        if (!active) return;
        setAutodeskConnected(Boolean(status.connected));
        setFormaConfigured(Boolean(status.configured));
      })
      .catch(() => undefined);

    const url = new URL(window.location.href);
    if (url.searchParams.get("autodesk") === "error") {
      const message =
        url.searchParams.get("message") ||
        "Không thể hoàn tất kết nối tài khoản Autodesk.";
      queueMicrotask(() => setError(message));
      url.searchParams.delete("autodesk");
      url.searchParams.delete("message");
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!autodeskConnected) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setFormaLoading(true);
    });
    fetch(`/api/autodesk/hubs?region=${encodeURIComponent(aecRegion)}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(await readApiError(response));
        return response.json() as Promise<{ hubs?: FormaHub[] }>;
      })
      .then((payload) => {
        if (!active) return;
        const hubs = payload.hubs || [];
        setFormaHubs(hubs);
        setSelectedFormaHubId(hubs[0]?.id || "");
        if (!hubs.length) {
          setError(
            `Không tìm thấy Forma Hub ở vùng ${aecRegion}. Hãy thử vùng khác hoặc kiểm tra AEC Data Model đã được kích hoạt.`,
          );
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Không thể đọc Forma Hub.");
      })
      .finally(() => {
        if (active) setFormaLoading(false);
      });
    return () => {
      active = false;
    };
  }, [aecRegion, autodeskConnected]);

  useEffect(() => {
    if (!autodeskConnected || !selectedFormaHubId) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setFormaLoading(true);
    });
    fetch(
      `/api/autodesk/projects?hubId=${encodeURIComponent(
        selectedFormaHubId,
      )}&region=${encodeURIComponent(aecRegion)}`,
      { cache: "no-store" },
    )
      .then(async (response) => {
        if (!response.ok) throw new Error(await readApiError(response));
        return response.json() as Promise<{ projects?: FormaProject[] }>;
      })
      .then((payload) => {
        if (!active) return;
        const projects = payload.projects || [];
        setFormaProjects(projects);
        setSelectedFormaProjectId(projects[0]?.id || "");
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Không thể đọc dự án Forma.");
      })
      .finally(() => {
        if (active) setFormaLoading(false);
      });
    return () => {
      active = false;
    };
  }, [aecRegion, autodeskConnected, selectedFormaHubId]);

  useEffect(() => {
    const hub = formaHubs.find((item) => item.id === selectedFormaHubId);
    const project = formaProjects.find((item) => item.id === selectedFormaProjectId);
    if (!autodeskConnected || !project) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setFormaLoading(true);
    });
    const modelRequest = fetch(
      `/api/autodesk/models?projectId=${encodeURIComponent(
        project.id,
      )}&region=${encodeURIComponent(aecRegion)}`,
      { cache: "no-store" },
    ).then(async (response) => {
      if (!response.ok) throw new Error(await readApiError(response));
      return response.json() as Promise<{ models?: FormaModel[] }>;
    });
    const folderRequest =
      hub?.dataManagementHubId && project.dataManagementProjectId
        ? fetch(
            `/api/autodesk/folders?hubId=${encodeURIComponent(
              hub.dataManagementHubId,
            )}&projectId=${encodeURIComponent(project.dataManagementProjectId)}`,
            { cache: "no-store" },
          ).then(async (response) => {
            if (!response.ok) throw new Error(await readApiError(response));
            return response.json() as Promise<{ folders?: FormaFolder[] }>;
          })
        : Promise.resolve({ folders: [] as FormaFolder[] });
    Promise.all([modelRequest, folderRequest])
      .then(([modelsPayload, foldersPayload]) => {
        if (!active) return;
        const modelItems = modelsPayload.models || [];
        const folderItems = foldersPayload.folders || [];
        setFormaModels(modelItems);
        setFormaFolders(folderItems);
        setSelectedFormaModelId(modelItems[0]?.id || "");
        setSelectedFormaFolderId(folderItems[0]?.id || "");
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Không thể đọc dữ liệu dự án Forma.");
      })
      .finally(() => {
        if (active) setFormaLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    aecRegion,
    autodeskConnected,
    formaHubs,
    formaProjects,
    selectedFormaHubId,
    selectedFormaProjectId,
  ]);

  useEffect(() => {
    let active = true;
    const loadRules = async () => {
      try {
        const response = await fetch(
          `/api/rules?ruleSet=${encodeURIComponent(ruleSet)}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error(await readApiError(response));
        const payload = (await response.json()) as {
          rules?: Array<{
            id: string;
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
            priority?: number;
          }>;
        };
        if (!active || !payload.rules?.length) return;
        setRules(
          payload.rules.map((item) => {
            const template = DEFAULT_QS_RULES.find(
              (candidate) => candidate.workCode === item.workCode,
            );
            return {
              id: item.id,
              category: categoryLabel(item.category),
              categoryKey: item.category,
              code: item.workCode,
              normCode: item.normCode || "",
              workItem: item.workName,
              source: item.parameterName,
              formula: template?.formulaLabel || item.formula,
              formulaMode: item.formula,
              unit: item.unit,
              discipline: item.discipline,
              familyPattern: item.familyPattern || null,
              typePattern: item.typePattern || null,
              systemCode: item.systemCode || null,
              systemName: item.systemName || null,
              matchParameterNames: item.matchParameterNames || null,
              matchParameterValues: item.matchParameterValues || null,
              priority: item.priority ?? template?.priority ?? 100,
            };
          }),
        );
        setShowAllRules(false);
      } catch {
        if (active) setRules(initialRules);
      }
    };
    void loadRules();
    return () => {
      active = false;
    };
  }, [ruleSet]);

  useEffect(() => {
    if (!showVersionWarning) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowVersionWarning(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [showVersionWarning]);

  const acceptFiles = async (selected: File[]) => {
    setError(null);
    setResultNotice(null);
    if (!selected.length) return;
    const invalid = selected.find((candidate) => !candidate.name.toLowerCase().endsWith(".rvt"));
    if (invalid) {
      setError(`Tệp ${invalid.name} không phải mô hình .RVT.`);
      return;
    }
    const oversized = selected.find((candidate) => candidate.size > 2 * 1024 ** 3);
    if (oversized) {
      setError(`Tệp ${oversized.name} vượt quá giới hạn 2 GB.`);
      return;
    }
    setInspectingVersions(true);
    try {
      const inspected = await Promise.all(
        selected.map(async (file) => {
          const revitVersion = await detectRevitVersion(file);
          return {
            id: `${file.name}-${file.size}-${file.lastModified}`,
            file,
            discipline: inferDiscipline(file.name),
            revitVersion,
            compatibility: classifyRevitVersion(revitVersion),
          } satisfies ModelInput;
        }),
      );
      setModels((current) => {
        const combined = [...current];
        for (const model of inspected) {
          if (!combined.some((item) => item.id === model.id)) {
            combined.push(model);
          }
        }
        return combined.slice(0, 10);
      });
      setHasResult(false);
      setActiveStep(1);
    } catch {
      setError("Không thể đọc thông tin phiên bản từ file RVT đã chọn.");
    } finally {
      setInspectingVersions(false);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void acceptFiles(Array.from(event.target.files || []));
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void acceptFiles(Array.from(event.dataTransfer.files || []));
  };

  const addRule = () => {
    setRuleExportStatus("idle");
    setRuleExportMessage(null);
    setRules((current) => [
      ...current,
      {
        id: `rule-${Date.now()}`,
        category: "Walls",
        categoryKey: "OST_Walls",
        code: `QS-MOI-${String(current.length + 1).padStart(3, "0")}`,
        normCode: "",
        workItem: "Công tác mới",
        source: "HOST_AREA_COMPUTED",
        formula: "Diện tích",
        formulaMode: "value",
        unit: "m²",
        discipline: ruleDiscipline === "Tất cả" ? "Kiến trúc" : ruleDiscipline,
        familyPattern: null,
        typePattern: null,
        systemCode: null,
        systemName: null,
        matchParameterNames: null,
        matchParameterValues: null,
        priority: 900 + current.length,
      },
    ]);
    setShowAllRules(true);
  };

  const updateRule = (id: string, field: keyof Rule, value: string) => {
    setRuleExportStatus("idle");
    setRuleExportMessage(null);
    setRules((current) =>
      current.map((rule) => {
        if (rule.id !== id) return rule;
        if (field === "category") {
          return {
            ...rule,
            category: value,
            categoryKey: CATEGORY_KEY_BY_LABEL[value] || value,
          };
        }
        if (field === "formula") {
          return {
            ...rule,
            formula: value,
            formulaMode: formulaModeFromText(value),
          };
        }
        if (field === "systemCode") {
          const systemCode = value.toUpperCase().trim();
          const technicalSystem = TECHNICAL_SYSTEM_BY_CODE.get(systemCode);
          return {
            ...rule,
            systemCode,
            systemName: technicalSystem?.name || rule.systemName || null,
            discipline: technicalSystem?.discipline || rule.discipline,
            matchParameterNames: technicalSystem
              ? SYSTEM_PARAMETER_ALIASES.join("|")
              : rule.matchParameterNames,
            matchParameterValues: technicalSystem
              ? technicalSystem.matchValues.join("|")
              : rule.matchParameterValues,
          };
        }
        return { ...rule, [field]: value };
      }),
    );
  };

  const persistRules = async (items: Rule[]) => {
    const response = await fetch("/api/rules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rules: items.map((rule) => ({
          ruleSet,
          category:
            rule.categoryKey ||
            CATEGORY_KEY_BY_LABEL[rule.category] ||
            rule.category,
          familyPattern: rule.familyPattern || null,
          typePattern: rule.typePattern || null,
          systemCode: rule.systemCode || null,
          systemName: rule.systemName || null,
          matchParameterNames: rule.matchParameterNames || null,
          matchParameterValues: rule.matchParameterValues || null,
          parameterName: rule.source,
          workCode: rule.code,
          normCode: rule.normCode || null,
          workName: rule.workItem,
          discipline: rule.discipline,
          formula: rule.formulaMode || formulaModeFromText(rule.formula),
          unit: rule.unit,
          factor: 1,
          priority: rule.priority,
          enabled: true,
        })),
      }),
    });
    if (!response.ok) throw new Error(await readApiError(response));
  };

  const syncRules = async () => persistRules(rules);

  const applyImportedRule = (
    current: Rule | undefined,
    incoming: MappingRuleExportInput,
  ): Rule => ({
    id: current?.id || `imported-${incoming.code}-${crypto.randomUUID()}`,
    category: incoming.category,
    categoryKey:
      incoming.categoryKey ||
      CATEGORY_KEY_BY_LABEL[incoming.category] ||
      incoming.category,
    code: incoming.code,
    normCode: incoming.normCode,
    workItem: incoming.workItem,
    source: incoming.source,
    formula: incoming.formula,
    formulaMode: incoming.formulaMode || formulaModeFromText(incoming.formula),
    unit: incoming.unit,
    discipline: incoming.discipline,
    familyPattern: incoming.familyPattern || null,
    typePattern: incoming.typePattern || null,
    systemCode: incoming.systemCode || null,
    systemName: incoming.systemName || null,
    matchParameterNames: incoming.matchParameterNames || null,
    matchParameterValues: incoming.matchParameterValues || null,
    priority: incoming.priority,
  });

  const simulateProcessing = () => {
    setError(null);
    setResultNotice(null);
    setProcessing(true);
    setHasResult(false);
    setActiveStep(3);
    setProcessingStage(0);
    setUploadProgress(0);
    setBoqRows(sampleBoq);
    setResultPage(1);
    setResultElementCount(5601);
    window.setTimeout(
      () =>
        document
          .querySelector("#workflow")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      50,
    );

    let stage = 0;
    const timer = window.setInterval(() => {
      stage += 1;
      if (stage >= processingStages.length) {
        window.clearInterval(timer);
        setProcessing(false);
        setHasResult(true);
        setProcessingStage(processingStages.length - 1);
      } else {
        setProcessingStage(stage);
      }
    }, 520);
  };

  const saveActiveJobCheckpoint = (checkpoint: ActiveJobCheckpoint) => {
    window.localStorage.setItem(
      ACTIVE_JOB_STORAGE_KEY,
      JSON.stringify(checkpoint),
    );
    setActiveJobCheckpoint(checkpoint);
  };

  const clearActiveJobCheckpoint = (jobId?: string) => {
    const stored = parseActiveJobCheckpoint(
      window.localStorage.getItem(ACTIVE_JOB_STORAGE_KEY),
    );
    if (jobId && stored && stored.jobId !== jobId) return;
    window.localStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
    setActiveJobCheckpoint((current) =>
      jobId && current?.jobId !== jobId ? current : null,
    );
  };

  const pollJobResult = async (
    jobId: string,
    fallbackDiscipline: BoqRow["discipline"],
    sourceLabel: string,
  ) => {
    if (activePollJobIdRef.current && activePollJobIdRef.current !== jobId) {
      throw new Error(
        "Một phiên mô hình khác đang được tiếp tục trên trình duyệt này.",
      );
    }
    activePollJobIdRef.current = jobId;
    let transientServerFailures = 0;
    let lastProgressAt = Date.now();
    let lastProgressSignature = "";
    try {
      for (;;) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        let statusResponse: Response;
        try {
          statusResponse = await fetch(`/api/jobs/${jobId}`, {
            cache: "no-store",
            signal: AbortSignal.timeout(110_000),
          });
        } catch {
          transientServerFailures += 1;
          if (
            transientServerFailures > MAX_CONSECUTIVE_JOB_STATUS_FAILURES
          ) {
            throw new Error(
              "Kết nối tới phiên xử lý bị gián đoạn quá lâu. Checkpoint vẫn được giữ; hãy nhấn “Tiếp tục phiên” để chạy tiếp.",
            );
          }
          setProcessingStage(2);
          setCurrentModel(
            `${sourceLabel} · Mất kết nối tạm thời · tự thử lại ${transientServerFailures}/${MAX_CONSECUTIVE_JOB_STATUS_FAILURES}`,
          );
          await new Promise((resolve) =>
            window.setTimeout(
              resolve,
              jobStatusRetryDelayMs(transientServerFailures),
            ),
          );
          continue;
        }
      if (!statusResponse.ok) {
        const failure = await readApiFailure(statusResponse);
        const retryable = statusResponse.status >= 500 && statusResponse.status <= 504;
        if (
          retryable &&
          transientServerFailures < MAX_CONSECUTIVE_JOB_STATUS_FAILURES
        ) {
          transientServerFailures += 1;
          setProcessingStage(2);
          setCurrentModel(
            `${sourceLabel} · Đang chia nhỏ dữ liệu MEPF · tự thử lại ${transientServerFailures}/${MAX_CONSECUTIVE_JOB_STATUS_FAILURES}`,
          );
          await new Promise((resolve) =>
            window.setTimeout(
              resolve,
              jobStatusRetryDelayMs(transientServerFailures),
            ),
          );
          continue;
        }
        throw new Error(failure.message);
      }
      transientServerFailures = 0;
      const statusPayload = (await statusResponse.json()) as {
        job: {
          status: string;
          progress?: number;
          errorMessage?: string | null;
          aecStatus?: string;
          aecCategory?: string;
          aecProcessedCount?: number;
          retryAfterSeconds?: number;
        };
      };
      const job = statusPayload.job;
      const progressSignature = jobProgressSignature(job);
      if (progressSignature !== lastProgressSignature) {
        lastProgressSignature = progressSignature;
        lastProgressAt = Date.now();
      } else if (Date.now() - lastProgressAt > JOB_STALL_TIMEOUT_MS) {
        throw new Error(
          "Phiên chưa có tiến triển trong 30 phút nên đã tạm dừng kiểm tra. Checkpoint vẫn được giữ; hãy nhấn “Tiếp tục phiên” để chạy tiếp.",
        );
      }
      if (job.status === "failed") {
        clearActiveJobCheckpoint(jobId);
        throw new Error(
          job.errorMessage || `${sourceLabel} không thể xử lý mô hình.`,
        );
      }
      if (job.status === "waiting-aec") {
        setProcessingStage(1);
        setCurrentModel((current) =>
          current.includes("Đang tạo AEC Data Model")
            ? current
            : `${current} · Đang tạo AEC Data Model`,
        );
      } else if (job.status === "processing") {
        setProcessingStage((job.progress || 0) > 70 ? 3 : 2);
        if (job.aecCategory) {
          setCurrentModel(
            `${sourceLabel} · ${job.aecCategory} · ${(
              job.aecProcessedCount || 0
            ).toLocaleString("vi-VN")} phần tử`,
          );
        }
      }
      if (
        [
          "rate-limited",
          "storage-rate-limited",
          "upstream-retrying",
          "busy",
        ].includes(
          job.aecStatus || "",
        )
      ) {
        if (job.aecStatus === "storage-rate-limited") {
          setCurrentModel(
            `${sourceLabel} · Đang điều tiết luồng đọc dữ liệu · sẽ tự thử lại`,
          );
        } else if (job.aecStatus === "busy") {
          setCurrentModel(`${sourceLabel} · Đang chờ lượt xử lý an toàn`);
        } else if (job.aecStatus === "upstream-retrying") {
          setCurrentModel(
            `${sourceLabel} · Autodesk AEC đang phản hồi chậm · sẽ tự thử lại`,
          );
        } else {
          setCurrentModel(
            `${sourceLabel} · Autodesk đang giới hạn tốc độ · sẽ tự thử lại`,
          );
        }
        await new Promise((resolve) =>
          window.setTimeout(resolve, (job.retryAfterSeconds || 5) * 1000),
        );
      }
      if (job.status !== "completed") continue;

      setProcessingStage(4);
      const resultResponse = await fetch(`/api/jobs/${jobId}/result`, {
        cache: "no-store",
      });
      if (!resultResponse.ok) throw new Error(await readApiError(resultResponse));
      const result = (await resultResponse.json()) as {
        engine?: string;
        summary?: {
          sourceElementCount?: number;
          elementCount?: number;
          matchedElementCount?: number;
        };
        boqRows?: Array<{
          workCode: string;
          normCode?: string;
          workName: string;
          discipline: string;
          unit: string;
          quantity: number;
          elementCount: number;
          sourceCategory: string;
          systemCode?: string;
          systemName?: string;
          sourceSystem?: string;
          scheduleType?: string;
          material?: string;
          elementIds?: string[];
          externalIds?: string[];
          level?: string;
          zone?: string;
          elementType?: string;
          dimensions?: string;
          dimensionParameters?: BoqRow["dimensionParameters"];
          description?: string;
          needsReview?: boolean;
        }>;
        warnings?: Array<{ message?: string }>;
        quantityDiagnostics?: Array<{
          parameterName: string;
          affectedElements: number;
          availableParameters: string[];
        }>;
        categoryDiagnostics?: Array<{ category: string; count: number }>;
      };
      const extractedRows: BoqRow[] = (result.boqRows || []).map((row, index) => ({
        id: index + 1,
        code: row.workCode,
        normCode: row.normCode,
        workItem: row.workName,
        discipline: (boqDisciplines.includes(row.discipline as BoqRow["discipline"])
          ? row.discipline
          : fallbackDiscipline) as BoqRow["discipline"],
        unit: row.unit,
        quantity: row.quantity,
        elementCount: row.elementCount,
        source: row.sourceCategory,
        systemCode: row.systemCode,
        systemName: row.systemName,
        sourceSystem: row.sourceSystem,
        scheduleType: row.scheduleType,
        material: row.material,
        elementIds: row.elementIds,
        externalIds: row.externalIds,
        status: row.needsReview
          ? row.normCode && !row.normCode.startsWith("N/A")
            ? "Cần xác nhận thông số"
            : "Cần kiểm tra"
          : "Đã ánh xạ",
        level: row.level,
        zone: row.zone,
        elementType: row.elementType,
        dimensions: row.dimensions,
        dimensionParameters: row.dimensionParameters,
        description: row.description,
      }));
      const sourceElementCount =
        result.summary?.sourceElementCount ?? result.summary?.elementCount ?? 0;
      const eligibleElementCount = result.summary?.elementCount || 0;
      const actualSourceLabel = result.engine || sourceLabel;
      let notice: string | null = null;
      if (!extractedRows.length) {
        if (!sourceElementCount) {
          notice =
            result.warnings?.find((warning) => warning.message)?.message ||
            `${actualSourceLabel} chưa trả về cấu kiện Instance phù hợp.`;
        } else if (!eligibleElementCount) {
          const topCategories = (result.categoryDiagnostics || [])
            .slice(0, 4)
            .map(
              (item) =>
                `${item.category} (${item.count.toLocaleString("vi-VN")})`,
            )
            .join(", ");
          notice = `${actualSourceLabel} đã đọc ${sourceElementCount.toLocaleString(
            "vi-VN",
          )} đối tượng nhưng chưa có Category phù hợp với bộ quy tắc đang chọn.${
            topCategories ? ` Category nhận diện nhiều nhất: ${topCategories}.` : ""
          }`;
        } else {
          const availableParameters = (result.quantityDiagnostics || [])
            .flatMap((diagnostic) => diagnostic.availableParameters || [])
            .filter(
              (parameter, index, parameters) =>
                parameter && parameters.indexOf(parameter) === index,
            )
            .slice(0, 6);
          notice = `Đã nhận ${eligibleElementCount.toLocaleString(
            "vi-VN",
          )} cấu kiện phù hợp Category nhưng chưa đọc được Parameter khối lượng theo quy tắc.${
            availableParameters.length
              ? ` Parameter đang trả về: ${availableParameters.join(", ")}.`
              : ""
          }`;
        }
      }
      clearActiveJobCheckpoint(jobId);
      return {
        rows: extractedRows,
        elementCount: sourceElementCount,
        notice,
      };
      }
    } finally {
      if (activePollJobIdRef.current === jobId) {
        activePollJobIdRef.current = null;
      }
    }
  };

  const runRealExtraction = async (model: ModelInput, batchIndex: number, batchCount: number) => {
    const selectedFile = model.file;
    setCurrentModel(`${model.discipline} · ${selectedFile.name}`);
    const createResponse = await fetch("/api/jobs", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientContractVersion: JOB_API_CONTRACT_VERSION,
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        revitVersion: model.revitVersion,
        compatibilityAcknowledged: true,
        ruleSet,
        discipline: model.discipline,
      }),
    });
    if (!createResponse.ok) {
      const failure = await readApiFailure(createResponse);
      if (failure.code === "CLIENT_REFRESH_REQUIRED") {
        reloadOnceForContractMismatch();
      }
      throw new Error(failure.message);
    }
    const created = (await createResponse.json()) as {
      job: { id: string };
      upload: ApiUploadBatch;
    };
    const jobId = created.job.id;
    let upload = created.upload;
    const partSize = upload.partSize;
    const totalParts = upload.totalParts;
    let uploadKey = upload.uploadKey;
    let uploadedParts = 0;

    while (true) {
      for (let index = 0; index < upload.urls.length; index += 1) {
        const partNumber = upload.firstPart + index;
        const start = (partNumber - 1) * partSize;
        const end = Math.min(start + partSize, selectedFile.size);
        const partResponse = await fetch(upload.urls[index], {
          method: "PUT",
          body: selectedFile.slice(start, end),
        });
        if (!partResponse.ok) {
          throw new Error(`Không thể tải phần ${partNumber}/${totalParts} của mô hình.`);
        }
        uploadedParts += 1;
        setUploadProgress(
          Math.round(((batchIndex + uploadedParts / totalParts) / batchCount) * 100),
        );
      }

      uploadKey = upload.uploadKey;
      if (!upload.nextPart) break;
      const nextResponse = await fetch(`/api/jobs/${jobId}/upload-urls`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uploadKey,
          firstPart: upload.nextPart,
          totalParts,
        }),
      });
      if (!nextResponse.ok) throw new Error(await readApiError(nextResponse));
      const next = (await nextResponse.json()) as {
        upload: Omit<ApiUploadBatch, "partSize" | "totalParts">;
      };
      upload = { ...next.upload, partSize, totalParts };
    }

    setProcessingStage(1);
    const completeResponse = await fetch(`/api/jobs/${jobId}/complete-upload`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uploadKey }),
    });
    if (!completeResponse.ok) throw new Error(await readApiError(completeResponse));

    saveActiveJobCheckpoint({
      jobId,
      fallbackDiscipline: model.discipline,
      sourceLabel: "Autodesk APS",
      modelLabel: selectedFile.name,
      startedAt: Date.now(),
    });
    return pollJobResult(jobId, model.discipline, "Autodesk APS");
  };

  const formaScope = () => {
    const hub = formaHubs.find((item) => item.id === selectedFormaHubId);
    const project = formaProjects.find(
      (item) => item.id === selectedFormaProjectId,
    );
    if (!hub || !project || !project.dataManagementProjectId) {
      throw new Error("Hãy chọn Forma Hub và dự án hợp lệ.");
    }
    return { hub, project };
  };

  const runExistingFormaExtraction = async () => {
    const { hub, project } = formaScope();
    const selectedModel = formaModels.find(
      (item) => item.id === selectedFormaModelId,
    );
    if (!selectedModel) throw new Error("Hãy chọn mô hình đã có trên Forma.");
    setCurrentModel(`Forma · ${selectedModel.name}`);
    const response = await fetch("/api/forma/jobs", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientContractVersion: JOB_API_CONTRACT_VERSION,
        mode: "existing",
        region: aecRegion,
        hubId: hub.id,
        dataManagementHubId: hub.dataManagementHubId,
        projectId: project.id,
        dataManagementProjectId: project.dataManagementProjectId,
        elementGroupId: selectedModel.id,
        fileUrn: selectedModel.fileUrn,
        fileName: selectedModel.name,
        revitVersion: "2024+",
        ruleSet,
        discipline: formaDiscipline,
      }),
    });
    if (!response.ok) {
      const failure = await readApiFailure(response);
      if (failure.code === "CLIENT_REFRESH_REQUIRED") {
        reloadOnceForContractMismatch();
      }
      throw new Error(failure.message);
    }
    const payload = (await response.json()) as { job: { id: string } };
    saveActiveJobCheckpoint({
      jobId: payload.job.id,
      fallbackDiscipline: formaDiscipline,
      sourceLabel: "Autodesk Forma AEC Data Model",
      modelLabel: selectedModel.name,
      startedAt: Date.now(),
    });
    return pollJobResult(
      payload.job.id,
      formaDiscipline,
      "Autodesk Forma AEC Data Model",
    );
  };

  const runFormaUploadExtraction = async (
    model: ModelInput,
    batchIndex: number,
    batchCount: number,
  ) => {
    const { hub, project } = formaScope();
    if (!selectedFormaFolderId) {
      throw new Error("Hãy chọn thư mục đích trên Forma.");
    }
    const selectedFile = model.file;
    setCurrentModel(`Đang tải lên Forma · ${selectedFile.name}`);
    const response = await fetch("/api/forma/jobs", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientContractVersion: JOB_API_CONTRACT_VERSION,
        mode: "upload",
        region: aecRegion,
        hubId: hub.id,
        dataManagementHubId: hub.dataManagementHubId,
        projectId: project.id,
        dataManagementProjectId: project.dataManagementProjectId,
        folderId: selectedFormaFolderId,
        fileName: selectedFile.name,
        fileSize: selectedFile.size,
        revitVersion: model.revitVersion,
        ruleSet,
        discipline: model.discipline,
      }),
    });
    if (!response.ok) {
      const failure = await readApiFailure(response);
      if (failure.code === "CLIENT_REFRESH_REQUIRED") {
        reloadOnceForContractMismatch();
      }
      throw new Error(failure.message);
    }
    const created = (await response.json()) as {
      job: { id: string };
      upload: ApiUploadBatch;
    };
    const jobId = created.job.id;
    let upload = created.upload;
    const partSize = upload.partSize;
    const totalParts = upload.totalParts;
    let uploadKey = upload.uploadKey;
    let uploadedParts = 0;

    while (true) {
      for (let index = 0; index < upload.urls.length; index += 1) {
        const partNumber = upload.firstPart + index;
        const start = (partNumber - 1) * partSize;
        const end = Math.min(start + partSize, selectedFile.size);
        const partResponse = await fetch(upload.urls[index], {
          method: "PUT",
          body: selectedFile.slice(start, end),
        });
        if (!partResponse.ok) {
          throw new Error(
            `Không thể tải phần ${partNumber}/${totalParts} lên Forma.`,
          );
        }
        uploadedParts += 1;
        setUploadProgress(
          Math.round(
            ((batchIndex + uploadedParts / totalParts) / batchCount) * 100,
          ),
        );
      }
      uploadKey = upload.uploadKey;
      if (!upload.nextPart) break;
      const nextResponse = await fetch(
        `/api/forma/jobs/${jobId}/upload-urls`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            uploadKey,
            firstPart: upload.nextPart,
            totalParts,
          }),
        },
      );
      if (!nextResponse.ok) throw new Error(await readApiError(nextResponse));
      const next = (await nextResponse.json()) as {
        upload: Omit<ApiUploadBatch, "partSize" | "totalParts">;
      };
      upload = { ...next.upload, partSize, totalParts };
    }

    setProcessingStage(1);
    const completeResponse = await fetch(
      `/api/forma/jobs/${jobId}/complete-upload`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadKey }),
      },
    );
    if (!completeResponse.ok) {
      throw new Error(await readApiError(completeResponse));
    }
    saveActiveJobCheckpoint({
      jobId,
      fallbackDiscipline: model.discipline,
      sourceLabel: "Autodesk Forma AEC Data Model",
      modelLabel: selectedFile.name,
      startedAt: Date.now(),
    });
    return pollJobResult(
      jobId,
      model.discipline,
      "Autodesk Forma AEC Data Model",
    );
  };

  const resumeActiveJob = async () => {
    const checkpoint = activeJobCheckpoint;
    if (!checkpoint || processing) return;

    setError(null);
    setResultNotice(null);
    setProcessing(true);
    setHasResult(false);
    setActiveStep(3);
    setProcessingStage(2);
    setUploadProgress(0);
    setCurrentModel(`${checkpoint.modelLabel} · Đang tiếp tục từ checkpoint`);
    window.setTimeout(
      () =>
        document
          .querySelector("#workflow")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      50,
    );

    try {
      const extracted = await pollJobResult(
        checkpoint.jobId,
        checkpoint.fallbackDiscipline as BoqRow["discipline"],
        checkpoint.sourceLabel,
      );
      setBoqRows(extracted.rows.map((row, index) => ({ ...row, id: index + 1 })));
      setResultPage(1);
      setResultElementCount(extracted.elementCount);
      setResultNotice(extracted.notice);
      setUploadProgress(100);
      setCurrentModel("");
      setProcessing(false);
      setHasResult(true);
    } catch (cause) {
      setProcessing(false);
      setCurrentModel("");
      setError(
        cause instanceof Error ? cause.message : "Không thể tiếp tục phiên mô hình.",
      );
      document.querySelector("#workspace")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const runProcessing = async (demo = false, versionAcknowledged = false) => {
    if (demo) {
      simulateProcessing();
      return;
    }
    if (sourceMode === "forma") {
      if (!formaConfigured) {
        setError("Máy chủ chưa được cấu hình Autodesk OAuth cho Forma.");
        return;
      }
      if (!autodeskConnected) {
        setError("Hãy kết nối tài khoản Autodesk trước khi đọc Forma.");
        return;
      }
      if (formaInputMode === "existing" && !selectedFormaModelId) {
        setError("Hãy chọn một mô hình đã có AEC Data Model trên Forma.");
        return;
      }
      if (formaInputMode === "upload" && !models.length) {
        setError("Hãy chọn file RVT 2024–2027 để tải lên Forma.");
        return;
      }
    } else {
      if (!models.length) {
        setError(
          "Hãy tải lên file RVT phiên bản 2023–2027 hoặc chọn “Chạy mô hình mẫu”.",
        );
        return;
      }
      if (!apsConfigured) {
        setError(
          "Máy chủ chưa được cấu hình tài khoản Autodesk APS. Anh vẫn có thể chạy mô hình mẫu để duyệt quy trình.",
        );
        return;
      }
    }
    if (!versionAcknowledged) {
      setShowVersionWarning(true);
      return;
    }
    if (
      (sourceMode === "aps" || formaInputMode === "upload") &&
      models.some((model) => !canProcessRevitVersion(model.revitVersion))
    ) {
      setError(
        "Chỉ có thể phân tích file đã xác định thuộc Revit 2023–2027. Hãy loại bỏ file không tương thích.",
      );
      return;
    }
    if (
      sourceMode === "forma" &&
      formaInputMode === "upload" &&
      models.some((model) => (model.revitVersion || 0) < 2024)
    ) {
      setError(
        "AEC Data Model yêu cầu Revit 2024 trở lên. Hãy dùng APS trực tiếp cho file Revit 2023.",
      );
      return;
    }

    setError(null);
    setResultNotice(null);
    setProcessing(true);
    setHasResult(false);
    setActiveStep(3);
    setProcessingStage(0);
    setUploadProgress(0);
    window.setTimeout(
      () =>
        document
          .querySelector("#workflow")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      50,
    );
    try {
      await syncRules();
      const combinedRows: BoqRow[] = [];
      let combinedElements = 0;
      const notices: string[] = [];
      if (sourceMode === "forma" && formaInputMode === "existing") {
        const extracted = await runExistingFormaExtraction();
        combinedRows.push(...extracted.rows);
        combinedElements += extracted.elementCount;
        if (extracted.notice) notices.push(extracted.notice);
      } else {
        for (let index = 0; index < models.length; index += 1) {
          const extracted =
            sourceMode === "forma"
              ? await runFormaUploadExtraction(
                  models[index],
                  index,
                  models.length,
                )
              : await runRealExtraction(models[index], index, models.length);
          combinedRows.push(...extracted.rows);
          combinedElements += extracted.elementCount;
          if (extracted.notice) notices.push(extracted.notice);
        }
      }
      setBoqRows(combinedRows.map((row, index) => ({ ...row, id: index + 1 })));
      setResultPage(1);
      setResultElementCount(combinedElements);
      setResultNotice(notices.length ? notices.join(" ") : null);
      setUploadProgress(100);
      setCurrentModel("");
      setProcessing(false);
      setHasResult(true);
    } catch (cause) {
      setProcessing(false);
      setCurrentModel("");
      setError(cause instanceof Error ? cause.message : "Không thể xử lý mô hình.");
      document.querySelector("#workspace")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const removeModel = (id: string) => {
    setModels((current) => current.filter((model) => model.id !== id));
    setShowVersionWarning(false);
    setHasResult(false);
    setActiveStep(1);
    setError(null);
    setResultNotice(null);
  };

  const resetFiles = () => {
    setModels([]);
    setShowVersionWarning(false);
    setHasResult(false);
    setActiveStep(1);
    setError(null);
    setResultNotice(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const exportBoq = async () => {
    if (excelExportStatus === "working") return;

    setExcelExportStatus("working");
    setExcelExportMessage("Đang tạo file Excel và sheet truy vết Element ID…");
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));

    try {
      const traceSheetName = "Truy vết ID";
      const revitVersions = models.length
      ? [...new Set(models.map((model) => model.revitVersion).filter(Boolean))]
          .sort()
          .map((version) => `Revit ${version}`)
          .join(" · ")
      : "Revit 2023–2027";
    const toExportRows = (rows: BoqRow[]) => rows.map((row, index) => ({
      STT: index + 1,
      "Mã định mức/nhóm": row.normCode || "Chưa xác định",
      "Mã công tác BIM": row.code,
      "Danh mục công tác": row.workItem,
      "Mã hệ thống": row.systemCode || "",
      "Tên hệ thống": row.systemName || "",
      "System nguồn Revit": row.sourceSystem || "",
      "Schedule / Type MEPF": row.scheduleType || "",
      "Vật liệu MEPF": row.material || "",
      "Element ID": identifiersForExcelCell(row.elementIds, traceSheetName),
      "External ID / UniqueId": identifiersForExcelCell(row.externalIds, traceSheetName),
      "Bộ môn": row.discipline,
      "ĐVT": row.unit,
      "Khối lượng BIM": row.quantity,
      "Hệ số QS": 1,
      "Khối lượng BOQ": row.quantity,
      "Số cấu kiện": row.elementCount,
      "Tầng / Level": row.level || "",
      "Type cấu kiện": row.elementType || "",
      Zone: row.zone || "",
      "Kích thước tổng hợp": row.dimensions || "",
      Size: row.dimensionParameters?.size || "",
      Width: row.dimensionParameters?.width || "",
      Height: row.dimensionParameters?.height || "",
      Depth: row.dimensionParameters?.depth || "",
      Diameter: row.dimensionParameters?.diameter || "",
      Thickness: row.dimensionParameters?.thickness || "",
      Length: row.dimensionParameters?.length || "",
      "Description / Mô tả": row.description || "",
      "Nguồn Revit": row.source,
      "Trạng thái": row.status,
    }));
    const summaryRows = toExportRows(groupedBoqRows);
    const identifierTraceRows = groupedBoqRows.flatMap((row, rowIndex) => {
      const elementIds = uniqueExcelIdentifiers(row.elementIds);
      const externalIds = uniqueExcelIdentifiers(row.externalIds);
      const traceLength = identifierTraceLength(elementIds, externalIds);

      return Array.from({ length: traceLength }, (_, identifierIndex) => ({
        "BOQ STT": rowIndex + 1,
        "Mã công tác BIM": row.code,
        "Mã định mức/nhóm": row.normCode || "Chưa xác định",
        "Tên công tác": row.workItem,
        "Bộ môn": row.discipline,
        "System nguồn Revit": row.sourceSystem || row.systemName || "",
        "Schedule / Type MEPF": row.scheduleType || "",
        "Vật liệu MEPF": row.material || "",
        "Tầng / Level": row.level || "",
        "Type cấu kiện": row.elementType || "",
        "Revit Element ID": elementIds[identifierIndex] || "",
        "External ID / UniqueId": externalIds[identifierIndex] || "",
        "Nguồn Revit": row.source,
      }));
    });
    const ruleRows = rules.map((rule, index) => ({
      STT: index + 1,
      "Revit Category": rule.category,
      "Mã hệ thống": rule.systemCode || "",
      "Tên hệ thống": rule.systemName || "",
      "Parameter nhận diện hệ": rule.matchParameterNames || "",
      "Giá trị nhận diện hệ": rule.matchParameterValues || "",
      "Mã công tác BIM": rule.code,
      "Mã định mức/nhóm": rule.normCode || "Chưa xác định",
      "Tên công tác": rule.workItem,
      "Parameter nguồn": rule.source,
      "Công thức QS": rule.formula,
      "Đơn vị": rule.unit,
    }));
    const componentFilterRows = componentFilters.map((filter, index) => ({
      STT: index + 1,
      "Tác động": componentFilterActionLabel(filter.action),
      "Trường dữ liệu": BOQ_FILTER_FIELD_LABELS[filter.field],
      "Điều kiện": BOQ_FILTER_OPERATOR_LABELS[filter.operator],
      "Giá trị": valueLessFilterOperators.has(filter.operator) ? "—" : filter.value,
    }));
    const notes = [
      ["BIM BOQ QS — BIÊN BẢN KIỂM TRA"],
      ["Mô hình", models.length ? models.map((model) => `${model.discipline}: ${model.file.name}`).join(" | ") : "Mô hình mẫu"],
      ["Phiên bản mô hình", revitVersions],
      ["Bộ quy tắc", ruleSetLabel(ruleSet)],
      ["Danh mục hệ thống chuẩn", `${TECHNICAL_SYSTEMS.length} hệ ACMV, Điện, Cấp thoát nước và PCCC`],
      ["Nguyên tắc nhận diện", "Category + System + Material + Schedule/Type; các nhóm điều kiện bắt buộc được nối bằng &&"],
      ["Cách gom tổng", groupingModeLabel(groupingMode)],
      ["Số phần tử đã đọc", resultElementCount],
      ["Số điều kiện lọc cấu kiện", componentFilters.length],
      ["Số dòng nguồn bị loại", excludedSourceRowCount],
      ["Số cấu kiện bị loại khỏi khối lượng", excludedElementCount],
      ["Số dòng BOQ sau gom", groupedBoqRows.length],
      ["Số dòng truy vết ID", identifierTraceRows.length],
      ["Cần xác nhận/kiểm tra", groupedBoqRows.filter((row) => row.status !== "Đã ánh xạ").length],
      [],
      ["Truy vết cấu kiện", "Danh sách đầy đủ Revit Element ID và External ID/UniqueId nằm trong sheet Truy vết ID; bảng BOQ chỉ hiển thị trực tiếp danh sách khi không vượt giới hạn ô Excel."],
      ["Lưu ý", "Mã nhóm TT 38/2026/TT-BXD được gán tự động. QS/BIM Manager cần xác nhận vật liệu, kích thước, cao độ và biện pháp thi công để chọn mã chi tiết trước khi phát hành."],
    ];

    const workbook = XLSX.utils.book_new();
    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    const architectureSheet = XLSX.utils.json_to_sheet(toExportRows(groupedBoqRows.filter((row) => row.discipline === "Kiến trúc")));
    const structureSheet = XLSX.utils.json_to_sheet(toExportRows(groupedBoqRows.filter((row) => row.discipline === "Kết cấu")));
    const mepfDisciplines = new Set<BoqRow["discipline"]>([
      "MEP",
      "HVAC",
      "Điện",
      "Cấp thoát nước",
      "PCCC",
    ]);
    const mepSheet = XLSX.utils.json_to_sheet(
      toExportRows(groupedBoqRows.filter((row) => mepfDisciplines.has(row.discipline))),
    );
    const ruleSheet = XLSX.utils.json_to_sheet(ruleRows);
    const componentFilterSheet = XLSX.utils.json_to_sheet(
      componentFilterRows.length
        ? componentFilterRows
        : [{ STT: "—", "Tác động": "Không áp dụng bộ lọc cấu kiện" }],
    );
    const identifierTraceSheet = XLSX.utils.json_to_sheet(
      identifierTraceRows.length
        ? identifierTraceRows
        : [{ "BOQ STT": "—", "Revit Element ID": "Không có ID để truy vết" }],
    );
    const noteSheet = XLSX.utils.aoa_to_sheet(notes);
    const boqColumns = [
      { wch: 6 },
      { wch: 20 },
      { wch: 20 },
      { wch: 38 },
      { wch: 14 },
      { wch: 34 },
      { wch: 34 },
      { wch: 30 },
      { wch: 26 },
      { wch: 34 },
      { wch: 46 },
      { wch: 16 },
      { wch: 10 },
      { wch: 16 },
      { wch: 12 },
      { wch: 16 },
      { wch: 12 },
      { wch: 18 },
      { wch: 28 },
      { wch: 18 },
      { wch: 28 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 36 },
      { wch: 24 },
      { wch: 17 },
    ];
    summarySheet["!cols"] = boqColumns;
    architectureSheet["!cols"] = boqColumns;
    structureSheet["!cols"] = boqColumns;
    mepSheet["!cols"] = boqColumns;
    ruleSheet["!cols"] = [
      { wch: 6 },
      { wch: 28 },
      { wch: 12 },
      { wch: 34 },
      { wch: 44 },
      { wch: 54 },
      { wch: 20 },
      { wch: 20 },
      { wch: 42 },
      { wch: 28 },
      { wch: 24 },
      { wch: 10 },
    ];
    componentFilterSheet["!cols"] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 25 },
      { wch: 20 },
      { wch: 42 },
    ];
    identifierTraceSheet["!cols"] = [
      { wch: 10 },
      { wch: 20 },
      { wch: 22 },
      { wch: 38 },
      { wch: 18 },
      { wch: 34 },
      { wch: 28 },
      { wch: 28 },
      { wch: 20 },
      { wch: 32 },
      { wch: 22 },
      { wch: 46 },
      { wch: 28 },
    ];
    noteSheet["!cols"] = [{ wch: 24 }, { wch: 56 }];
    XLSX.utils.book_append_sheet(workbook, summarySheet, "BOQ Tổng hợp");
    XLSX.utils.book_append_sheet(workbook, architectureSheet, "BOQ Kiến trúc");
    XLSX.utils.book_append_sheet(workbook, structureSheet, "BOQ Kết cấu");
    XLSX.utils.book_append_sheet(workbook, mepSheet, "BOQ MEPF");
    XLSX.utils.book_append_sheet(workbook, ruleSheet, "Quy tắc QS");
    XLSX.utils.book_append_sheet(workbook, componentFilterSheet, "Bộ lọc BOQ");
    XLSX.utils.book_append_sheet(workbook, identifierTraceSheet, traceSheetName);
    XLSX.utils.book_append_sheet(workbook, noteSheet, "Kiểm tra");
    const workbookBytes = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array",
      compression: true,
    });
    const workbookBlob = new Blob([workbookBytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    if (!workbookBlob.size) throw new Error("File Excel được tạo nhưng không có dữ liệu.");

    const downloadUrl = URL.createObjectURL(workbookBlob);
    const downloadLink = document.createElement("a");
    downloadLink.href = downloadUrl;
    downloadLink.download = "BOQ_Kien_truc_Ket_cau_MEPF_Revit_2023-2027.xlsx";
    downloadLink.style.display = "none";
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 10_000);

    setExcelExportStatus("success");
    setExcelExportMessage(
      `Đã tạo file Excel với ${identifierTraceRows.length.toLocaleString("vi-VN")} dòng truy vết ID.`,
    );
    } catch (cause) {
      console.error("Không thể xuất BOQ Excel", cause);
      setExcelExportStatus("error");
      setExcelExportMessage(
        cause instanceof Error
          ? `Không thể tạo file Excel: ${cause.message}`
          : "Không thể tạo file Excel. Vui lòng thử lại.",
      );
    }
  };

  const filteredRules = useMemo(
    () => {
      const scoped =
        ruleDiscipline === "Tất cả"
          ? rules
          : rules.filter((rule) => rule.discipline === ruleDiscipline);
      return [...scoped].sort(
        (left, right) =>
          Number(Boolean(right.systemCode)) - Number(Boolean(left.systemCode)) ||
          left.priority - right.priority,
      );
    },
    [ruleDiscipline, rules],
  );
  const visibleRules = showAllRules ? filteredRules : filteredRules.slice(0, 4);
  const exportMappingRules = async () => {
    if (ruleExportStatus === "working" || !filteredRules.length) return;

    setRuleExportStatus("working");
    setRuleExportMessage("Đang tạo bảng quy tắc ánh xạ…");
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));

    try {
      const ruleRows = mappingRulesToExcelRows(filteredRules);
      const systemRows = technicalSystemsToExcelRows(TECHNICAL_SYSTEMS);
      const exportedAt = new Date();
      const scopeLabel =
        ruleDiscipline === "Tất cả" ? "Tất cả bộ môn" : ruleDiscipline;
      const informationRows = [
        ["BIM BOQ QS — BẢNG QUY TẮC ÁNH XẠ"],
        ["Phạm vi xuất", scopeLabel],
        ["Số quy tắc", ruleRows.length],
        ["Bộ quy tắc", ruleSetLabel(ruleSet)],
        ["Số hệ kỹ thuật chuẩn", TECHNICAL_SYSTEMS.length],
        ["Thời điểm xuất", exportedAt.toLocaleString("vi-VN")],
        [],
        [
          "Nguyên tắc điều kiện",
          "Dùng | cho các giá trị tương đương và && cho các nhóm điều kiện bắt buộc đồng thời: System && Material && Schedule/Type.",
        ],
        [
          "Lưu ý định mức",
          "Mã nhóm TT 38/2026/TT-BXD được gán tự động; QS/BIM Manager xác nhận mã chi tiết theo vật liệu, kích thước, cao độ và biện pháp thi công trước khi phát hành.",
        ],
      ];

      const workbook = XLSX.utils.book_new();
      const ruleSheet = XLSX.utils.json_to_sheet(ruleRows);
      const systemSheet = XLSX.utils.json_to_sheet(systemRows);
      const informationSheet = XLSX.utils.aoa_to_sheet(informationRows);

      ruleSheet["!cols"] = [
        { wch: 6 }, { wch: 28 }, { wch: 26 }, { wch: 18 }, { wch: 14 },
        { wch: 36 }, { wch: 52 }, { wch: 58 }, { wch: 28 }, { wch: 28 },
        { wch: 20 }, { wch: 22 }, { wch: 42 }, { wch: 30 }, { wch: 28 },
        { wch: 28 }, { wch: 10 }, { wch: 12 },
      ];
      ruleSheet["!autofilter"] = { ref: ruleSheet["!ref"] || "A1:R1" };
      ruleSheet["!rows"] = [{ hpt: 28 }];

      systemSheet["!cols"] = [
        { wch: 6 }, { wch: 14 }, { wch: 38 }, { wch: 30 }, { wch: 20 },
        { wch: 16 }, { wch: 16 }, { wch: 22 }, { wch: 70 },
      ];
      systemSheet["!autofilter"] = { ref: systemSheet["!ref"] || "A1:I1" };
      systemSheet["!rows"] = [{ hpt: 28 }];
      informationSheet["!cols"] = [{ wch: 26 }, { wch: 110 }];

      XLSX.utils.book_append_sheet(workbook, ruleSheet, "Quy tắc ánh xạ");
      XLSX.utils.book_append_sheet(workbook, systemSheet, "Danh mục hệ thống MEPF");
      XLSX.utils.book_append_sheet(workbook, informationSheet, "Thông tin");

      const workbookBytes = XLSX.write(workbook, {
        bookType: "xlsx",
        type: "array",
        compression: true,
      });
      const workbookBlob = new Blob([workbookBytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      if (!workbookBlob.size) {
        throw new Error("File Excel được tạo nhưng không có dữ liệu.");
      }

      const downloadUrl = URL.createObjectURL(workbookBlob);
      const downloadLink = document.createElement("a");
      downloadLink.href = downloadUrl;
      downloadLink.download = mappingRulesExcelFileName(scopeLabel, exportedAt);
      downloadLink.style.display = "none";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 10_000);

      setRuleExportStatus("success");
      setRuleExportMessage(
        `Đã xuất ${ruleRows.length.toLocaleString("vi-VN")} quy tắc · ${scopeLabel}.`,
      );
    } catch (cause) {
      console.error("Không thể xuất bảng quy tắc ánh xạ", cause);
      setRuleExportStatus("error");
      setRuleExportMessage(
        cause instanceof Error
          ? `Không thể tạo Excel: ${cause.message}`
          : "Không thể tạo file Excel. Vui lòng thử lại.",
      );
    }
  };

  const importMappingRules = async (file: File) => {
    if (ruleExportStatus === "working") return;

    setRuleExportStatus("working");
    setRuleExportMessage(`Đang đọc ${file.name}…`);

    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet =
        workbook.Sheets[MAPPING_RULE_SHEET_NAME] ||
        workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) {
        throw new Error("File Excel không có sheet quy tắc ánh xạ.");
      }

      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const parsed = parseMappingRuleExcelRows(rows);
      if (!parsed.rules.length) {
        throw new Error(
          parsed.errors[0] ||
            "Không tìm thấy quy tắc hợp lệ trong sheet “Quy tắc ánh xạ”.",
        );
      }

      const merged = mergeImportedMappingRules(
        rules,
        parsed.rules,
        applyImportedRule,
      );
      setRules(merged.rules);
      setShowAllRules(true);
      try {
        await persistRules(merged.rules);
      } catch (cause) {
        setRuleExportStatus("error");
        setRuleExportMessage(
          `Đã nạp ${parsed.rules.length.toLocaleString("vi-VN")} quy tắc vào bảng nhưng chưa lưu máy chủ: ${
            cause instanceof Error ? cause.message : "lỗi không xác định"
          }.`,
        );
        return;
      }

      const warning = parsed.errors.length
        ? ` ${parsed.errors.length.toLocaleString("vi-VN")} cảnh báo dòng.`
        : "";
      setRuleExportStatus("success");
      setRuleExportMessage(
        `Đã nhập ${parsed.rules.length.toLocaleString("vi-VN")} quy tắc từ Excel · thêm ${merged.added} · cập nhật ${merged.updated}.${warning}`,
      );
    } catch (cause) {
      console.error("Không thể nhập bảng quy tắc ánh xạ", cause);
      setRuleExportStatus("error");
      setRuleExportMessage(
        cause instanceof Error
          ? `Không thể nhập Excel: ${cause.message}`
          : "Không thể nhập file Excel. Vui lòng thử lại.",
      );
    }
  };
  const mappedCount = groupedBoqRows.filter(
    (row) => row.normCode && !row.normCode.startsWith("N/A"),
  ).length;
  const reviewCount = groupedBoqRows.filter((row) => row.status !== "Đã ánh xạ").length;
  const selectedFormaModel = formaModels.find(
    (model) => model.id === selectedFormaModelId,
  );

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="BIM BOQ QS - Trang chủ">
          <span className="brand-mark" aria-hidden="true"><Boxes size={22} strokeWidth={1.8} /></span>
          <span><strong>BIM BOQ</strong><small>QS AUTOMATION</small></span>
        </a>
        <nav className="topnav" aria-label="Điều hướng chính">
          <a href="#workspace" className="active">Trích xuất BOQ</a>
          <a href="#rules">Bộ quy tắc</a>
          <a href="#workflow">Quy trình</a>
        </nav>
        <div className="header-actions">
          <span className={`engine-pill ${autodeskConnected || apsConfigured ? "" : "demo"}`}><span className="status-dot" /> {autodeskConnected ? "Forma AEC Engine" : apsConfigured ? "APS Engine dự phòng" : "Chế độ mô phỏng"}</span>
          <button className="icon-button" aria-label="Cài đặt"><Settings2 size={19} /></button>
          <span className="avatar" aria-label="Tài khoản BIM Manager">BM</span>
        </div>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <div className="eyebrow"><Sparkles size={15} /> Định lượng BIM trên nền tảng web</div>
          <h1>Từ mô hình Revit đến BOQ<span>có thể kiểm soát.</span></h1>
          <p>Đọc mô hình Revit 2024–2027 trực tiếp từ Forma/AEC Data Model, chuẩn hóa tham số và ánh xạ khối lượng theo mã công tác QS. File Revit 2023 vẫn có thể dùng APS ở chế độ dự phòng.</p>
          <div className="hero-points">
            <span><ShieldCheck size={17} /> Giữ nguyên file gốc</span>
            <span><FileCheck2 size={17} /> Có dấu vết kiểm tra</span>
            <span><FileSpreadsheet size={17} /> Excel tách Kiến trúc · Kết cấu · MEPF</span>
          </div>
        </div>
        <div className="hero-system" aria-label="Trung tâm xử lý mô hình">
          <div className="system-card-head">
            <div>
              <span className="system-card-kicker">TRUNG TÂM XỬ LÝ MÔ HÌNH</span>
              <strong>Luồng dữ liệu BIM → BOQ</strong>
            </div>
            <span
              className={`system-live-status ${
                autodeskConnected || apsConfigured ? "ready" : "standby"
              }`}
            >
              <span className="status-dot" />
              {autodeskConnected
                ? "Forma đã kết nối"
                : apsConfigured
                  ? "APS dự phòng sẵn sàng"
                  : "Chờ kết nối"}
            </span>
          </div>
          <div className="engine-route" aria-label="Quy trình xử lý dữ liệu">
            <div className="engine-node primary">
              <span><Cloud size={20} /></span>
              <div><strong>Forma AEC</strong><small>Đọc Category · Parameter</small></div>
            </div>
            <ArrowRight className="engine-route-arrow" size={18} />
            <div className="engine-node">
              <span><Database size={20} /></span>
              <div><strong>QS Engine</strong><small>Ánh xạ · Gom khối lượng</small></div>
            </div>
            <ArrowRight className="engine-route-arrow" size={18} />
            <div className="engine-node">
              <span><FileSpreadsheet size={20} /></span>
              <div><strong>BOQ</strong><small>Kiểm tra · Xuất Excel</small></div>
            </div>
          </div>
          <div className="system-capabilities">
            <div><strong>2024–2027</strong><span>Forma / AEC Data Model</span></div>
            <div><strong>Revit 2023</strong><span>APS ở chế độ dự phòng</span></div>
            <div><strong>{rules.length.toLocaleString("vi-VN")}</strong><span>Quy tắc QS đang nạp</span></div>
          </div>
          <p className="system-card-note"><ShieldCheck size={15} /> Không hiển thị dữ liệu mẫu; trạng thái được cập nhật theo kết nối hiện tại.</p>
        </div>
      </section>

      <section className="workspace" id="workspace">
        <div className="section-heading">
          <div><span className="section-kicker">TẠO BOQ MỚI</span><h2>Thiết lập phiên trích xuất</h2></div>
          <div className="steps" aria-label="Tiến trình thiết lập">
            {[[1, "Mô hình"], [2, "Quy tắc QS"], [3, "Kết quả"]].map(([number, label], index) => (
              <div className={`step ${activeStep >= Number(number) ? "active" : ""}`} key={label}>
                <span>{activeStep > Number(number) ? <Check size={14} /> : number}</span><strong>{label}</strong>{index < 2 && <i />}
              </div>
            ))}
          </div>
        </div>

        <div className="setup-grid">
          <article className="panel upload-panel">
            <div className="panel-title">
              <div><span className="number-chip">01</span><div><h3>Nguồn mô hình Revit</h3><p>Ưu tiên Forma/AEC Data Model để không dùng quota Model Derivative.</p></div></div>
              <span className="required-tag">Bắt buộc</span>
            </div>
            <div className="source-mode-switch" role="tablist" aria-label="Chọn nguồn mô hình">
              <button className={sourceMode === "forma" ? "active" : ""} onClick={() => { setSourceMode("forma"); setError(null); }} role="tab" aria-selected={sourceMode === "forma"}><Cloud size={16} /><span><strong>Forma / AEC Data Model</strong><small>Khuyên dùng · Revit 2024+</small></span></button>
              <button className={sourceMode === "aps" ? "active" : ""} onClick={() => { setSourceMode("aps"); setError(null); }} role="tab" aria-selected={sourceMode === "aps"}><UploadCloud size={16} /><span><strong>APS trực tiếp</strong><small>Dự phòng · Revit 2023</small></span></button>
            </div>

            {sourceMode === "forma" && (
              <div className="forma-source-card">
                {!formaConfigured ? (
                  <div className="forma-connection warning"><AlertTriangle size={17} /><span><strong>Cần ứng dụng Autodesk Traditional Web App</strong><small>Không dùng Client ID của app Server-to-Server đang chạy APS dự phòng. Đăng ký callback <code>https://boq.bimonecadvn.com/api/autodesk/callback</code> rồi cấu hình bộ Client ID/Secret OAuth riêng.</small></span></div>
                ) : !autodeskConnected ? (
                  <div className="forma-connection"><Link2 size={17} /><span><strong>Kết nối tài khoản Autodesk</strong><small>Dùng quyền của chính người dùng để đọc Hub, dự án và mô hình Forma.</small></span><a className="button primary" href="/api/autodesk/login?returnTo=%2F%23workspace">Kết nối</a></div>
                ) : (
                  <>
                    <div className="forma-connection connected"><CheckCircle2 size={17} /><span><strong>Đã kết nối Autodesk</strong><small>AEC Data Model GraphQL · không gọi Model Derivative.</small></span><button type="button" onClick={async () => { await fetch("/api/autodesk/logout", { method: "POST" }); setAutodeskConnected(false); setFormaHubs([]); setFormaProjects([]); setFormaModels([]); setFormaFolders([]); setSelectedFormaHubId(""); setSelectedFormaProjectId(""); setSelectedFormaModelId(""); setSelectedFormaFolderId(""); }}>Ngắt kết nối</button></div>
                    <div className="forma-picker-grid">
                      <label><span>Vùng dữ liệu</span><div className="select-wrap"><select value={aecRegion} onChange={(event) => { setAecRegion(event.target.value); setFormaHubs([]); setFormaProjects([]); setFormaModels([]); setFormaFolders([]); setSelectedFormaHubId(""); setSelectedFormaProjectId(""); setSelectedFormaModelId(""); setSelectedFormaFolderId(""); setError(null); }}><option value="AUS">Australia (AUS)</option><option value="US">United States (US)</option><option value="EMEA">Europe / Middle East (EMEA)</option><option value="IND">India (IND)</option><option value="JPN">Japan (JPN)</option><option value="GBR">United Kingdom (GBR)</option><option value="DEU">Germany (DEU)</option><option value="CAN">Canada (CAN)</option></select><ChevronDown size={15} /></div></label>
                      <label><span>Forma Hub</span><div className="select-wrap"><select value={selectedFormaHubId} disabled={formaLoading || !formaHubs.length} onChange={(event) => { setSelectedFormaHubId(event.target.value); setFormaProjects([]); setFormaModels([]); setFormaFolders([]); setSelectedFormaProjectId(""); setSelectedFormaModelId(""); setSelectedFormaFolderId(""); }}><option value="">{formaLoading ? "Đang tải Hub…" : "Chọn Hub"}</option>{formaHubs.map((hub) => <option value={hub.id} key={hub.id}>{hub.name}</option>)}</select><ChevronDown size={15} /></div></label>
                      <label><span>Dự án</span><div className="select-wrap"><select value={selectedFormaProjectId} disabled={formaLoading || !formaProjects.length} onChange={(event) => { setSelectedFormaProjectId(event.target.value); setFormaModels([]); setFormaFolders([]); setSelectedFormaModelId(""); setSelectedFormaFolderId(""); }}><option value="">{formaLoading ? "Đang tải dự án…" : "Chọn dự án"}</option>{formaProjects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}</select><ChevronDown size={15} /></div></label>
                      <label><span>Bộ môn</span><div className="select-wrap"><select value={formaDiscipline} onChange={(event) => setFormaDiscipline(event.target.value as ModelInput["discipline"])}><option>Kiến trúc</option><option>Kết cấu</option><option>MEP</option></select><ChevronDown size={15} /></div></label>
                    </div>
                    <div className="forma-input-switch" role="tablist" aria-label="Cách lấy mô hình Forma">
                      <button className={formaInputMode === "existing" ? "active" : ""} onClick={() => setFormaInputMode("existing")}>Chọn mô hình đã có</button>
                      <button className={formaInputMode === "upload" ? "active" : ""} onClick={() => setFormaInputMode("upload")}>Tải RVT mới lên Forma</button>
                    </div>
                    {formaInputMode === "existing" ? (
                      <label className="forma-model-select"><span>Mô hình đã tạo AEC Data Model</span><div className="select-wrap"><select value={selectedFormaModelId} disabled={formaLoading || !formaModels.length} onChange={(event) => setSelectedFormaModelId(event.target.value)}><option value="">{formaLoading ? "Đang đọc mô hình…" : formaModels.length ? "Chọn mô hình" : "Chưa có mô hình khả dụng"}</option>{formaModels.map((model) => <option value={model.id} key={model.id}>{model.name}</option>)}</select><ChevronDown size={15} /></div><small>Chỉ hiện file được upload/publish sau khi Account Admin kích hoạt AEC Data Model.</small></label>
                    ) : (
                      <label className="forma-model-select"><span>Thư mục đích trên Forma</span><div className="select-wrap"><select value={selectedFormaFolderId} disabled={formaLoading || !formaFolders.length} onChange={(event) => setSelectedFormaFolderId(event.target.value)}><option value="">{formaLoading ? "Đang đọc thư mục…" : "Chọn thư mục"}</option>{formaFolders.map((folder) => <option value={folder.id} key={folder.id}>{folder.name}</option>)}</select><ChevronDown size={15} /></div><small>File mới sẽ kích hoạt tạo AEC Data Model tự động; thời gian chờ phụ thuộc kích thước mô hình.</small></label>
                    )}
                  </>
                )}
              </div>
            )}
            <input ref={fileInputRef} type="file" accept=".rvt" multiple onChange={handleFileChange} hidden />
            {(sourceMode === "aps" || (sourceMode === "forma" && formaInputMode === "upload")) && (!models.length ? (
              <div className={`dropzone ${isDragging ? "dragging" : ""}`} onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={() => setIsDragging(false)} onDrop={handleDrop} onClick={() => fileInputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") fileInputRef.current?.click(); }}>
                <span className="upload-icon"><UploadCloud size={26} /></span>
                <strong>Kéo thả file RVT vào đây</strong><p>{sourceMode === "forma" ? "File sẽ được lưu trên Forma trước khi phân tích" : "Upload tạm vào APS OSS và dùng Model Derivative"}</p><span className="file-limit">.RVT · {sourceMode === "forma" ? "Revit 2024–2027" : "Revit 2023–2027"} · tối đa 2 GB / file</span>
              </div>
            ) : (
              <div className="selected-models">
                {models.map((model) => (
                  <div className="selected-file compact" key={model.id}>
                    <span className="selected-file-icon"><FileText size={22} /></span>
                    <div className="selected-file-details"><strong>{model.file.name}</strong><p>{formatBytes(model.file.size)} · {model.revitVersion ? `Revit ${model.revitVersion}` : "Không xác định phiên bản"}</p><span className={`version-badge ${model.compatibility}`}>{revitCompatibilityLabel(model.compatibility)}</span></div>
                    <select value={model.discipline} onChange={(event) => setModels((current) => current.map((item) => item.id === model.id ? { ...item, discipline: event.target.value as ModelInput["discipline"] } : item))} aria-label={`Bộ môn của ${model.file.name}`}>
                      <option>Kiến trúc</option><option>Kết cấu</option><option>MEP</option>
                    </select>
                    <button onClick={() => removeModel(model.id)} aria-label={`Bỏ ${model.file.name}`}><X size={17} /></button>
                  </div>
                ))}
                <div className="model-list-actions"><button type="button" onClick={() => fileInputRef.current?.click()}><Plus size={15} /> Thêm mô hình</button><button type="button" onClick={resetFiles}><Trash2 size={15} /> Xóa danh sách</button></div>
              </div>
            ))}
            {activeJobCheckpoint && (
              <div className={`job-checkpoint ${processing ? "active" : ""}`}>
                <RefreshCw size={17} className={processing ? "spin" : ""} />
                <span>
                  <strong>{processing ? "Đang xử lý theo từng lô có checkpoint" : "Có phiên phân tích chưa hoàn tất"}</strong>
                  <small>{activeJobCheckpoint.modelLabel} · đã lưu tiến độ; tải lại trang vẫn có thể tiếp tục</small>
                </span>
                {!processing && (
                  <div>
                    <button type="button" className="resume" onClick={resumeActiveJob}>Tiếp tục phiên</button>
                    <button type="button" onClick={() => clearActiveJobCheckpoint(activeJobCheckpoint.jobId)}>Bỏ checkpoint</button>
                  </div>
                )}
              </div>
            )}
            {error && <div className="inline-error" role="alert"><AlertTriangle size={16} /> {error}</div>}
            <div className="upload-footnote"><ShieldCheck size={16} /><span>{sourceMode === "forma" ? "Token Autodesk được giữ phía máy chủ; ứng dụng chỉ truy vấn Category/Parameter cần cho BOQ." : "File OSS tạm được mã hóa khi truyền và xóa theo chính sách lưu trữ."}</span></div>
          </article>

          <article className="panel config-panel">
            <div className="panel-title"><div><span className="number-chip">02</span><div><h3>Cấu hình bóc tách</h3><p>Chọn phạm vi và cách nhóm khối lượng.</p></div></div></div>
            <div className="field-grid">
              <label><span>Bộ quy tắc QS</span><div className="select-wrap"><select onFocus={() => setActiveStep(2)} value={ruleSet} onChange={(event) => setRuleSet(event.target.value)}><option value="tt38-2026-v1">TT 38/2026/TT-BXD — mã nhóm tự động</option><option value="project-pdf-v1">Định mức dự án — tùy chỉnh</option><option value="vn-general-v1">Quy tắc doanh nghiệp — tùy chỉnh</option></select><ChevronDown size={16} /></div></label>
              <label><span>Nhóm kết quả theo</span><div className="select-wrap"><select value={groupingMode} onChange={(event) => { setGroupingMode(event.target.value as BoqGroupingMode); setResultPage(1); }}>{groupingOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select><ChevronDown size={16} /></div></label>
            </div>
            <fieldset className="discipline-picker">
              <legend>Trạng thái bộ môn</legend>
              <label><input type="checkbox" checked={sourceMode === "forma" && formaInputMode === "existing" ? formaDiscipline === "Kiến trúc" : models.some((model) => model.discipline === "Kiến trúc")} readOnly /><span><Layers3 size={16} /> Kiến trúc</span></label>
              <label><input type="checkbox" checked={sourceMode === "forma" && formaInputMode === "existing" ? formaDiscipline === "Kết cấu" : models.some((model) => model.discipline === "Kết cấu")} readOnly /><span><Boxes size={16} /> Kết cấu</span></label>
              <label><input type="checkbox" checked={sourceMode === "forma" && formaInputMode === "existing" ? formaDiscipline === "MEP" : models.some((model) => model.discipline === "MEP")} readOnly /><span><Database size={16} /> MEPF</span></label>
            </fieldset>
            <div className="legal-note"><AlertTriangle size={16} /><span>TT 38/2026/TT-BXD có hiệu lực từ 01/07/2026. Hệ thống gán mã nhóm tự động; mã chi tiết được chốt theo vật liệu, kích thước, cao độ và biện pháp thi công của cấu kiện.</span></div>
            <label className="switch-line"><span><strong>Đọc Tầng, Type, kích thước và Zone</strong><small>Dùng quan hệ Level/Type của AEC Data Model; APS Object Tree chỉ dùng ở chế độ dự phòng.</small></span><input type="checkbox" defaultChecked /><i aria-hidden="true" /></label>
          </article>
        </div>

        <div className="runbar">
          <div><span className="run-icon"><FolderUp size={18} /></span><p><strong>{sourceMode === "forma" && formaInputMode === "existing" ? (selectedFormaModelId ? "Mô hình Forma đã sẵn sàng" : "Chưa chọn mô hình Forma") : models.length ? `${models.length} mô hình đã sẵn sàng` : "Chưa chọn mô hình"}</strong><span>{sourceMode === "forma" ? `AEC Data Model · vùng ${aecRegion} · ${rules.length} quy tắc đang hoạt động` : models.length ? `${models.map((model) => model.discipline).join(" · ")} · APS Model Derivative dự phòng` : "Có thể dùng mô hình mẫu để xem trước toàn bộ quy trình."}</span></p></div>
          <div className="run-actions"><button className="button secondary" disabled={processing || Boolean(activeJobCheckpoint)} onClick={() => runProcessing(true)}><Sparkles size={17} /> Chạy mô hình mẫu</button><button className="button primary" disabled={processing || inspectingVersions || formaLoading} onClick={() => activeJobCheckpoint ? resumeActiveJob() : runProcessing(false)}>{inspectingVersions ? "Đang xác định phiên bản…" : activeJobCheckpoint ? "Tiếp tục phiên đang xử lý" : sourceMode === "forma" ? "Phân tích bằng Forma" : `Phân tích ${models.length || ""} mô hình`} {!inspectingVersions && <ArrowRight size={17} />}</button></div>
        </div>
      </section>

      <section className="rules-section" id="rules">
        <div className="section-heading compact">
          <div><span className="section-kicker">RULE ENGINE</span><h2>Bộ quy tắc ánh xạ QS</h2><p>Ánh xạ theo Category kết hợp System, Material và Schedule/Type để phân biệt đúng hệ MEPF, mã BIM, mã nhóm TT 38/2026 và đơn vị BOQ.</p></div>
          <button className="button secondary" onClick={addRule}><Plus size={17} /> Thêm quy tắc</button>
        </div>
        <div className="rules-card">
          <div className="rules-toolbar">
            <div className="rules-toolbar-summary">
              <span className="rules-toolbar-count"><ClipboardList size={17} /> {rules.length} quy tắc · {TECHNICAL_SYSTEMS.length} hệ chuẩn</span>
              {ruleExportMessage && <span className={`rules-export-message ${ruleExportStatus}`} role="status">{ruleExportMessage}</span>}
            </div>
            <div className="rules-toolbar-actions">
              <label className="rule-filter"><Filter size={16} /><span>Bộ môn</span><select value={ruleDiscipline} onChange={(event) => { setRuleDiscipline(event.target.value); setShowAllRules(false); setRuleExportStatus("idle"); setRuleExportMessage(null); }} aria-label="Lọc quy tắc theo bộ môn">{ruleDisciplineOptions.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={14} /></label>
              <input
                ref={ruleImportInputRef}
                type="file"
                accept=".xlsx,.xls"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void importMappingRules(file);
                }}
              />
              <button type="button" className="rules-import-button" onClick={() => ruleImportInputRef.current?.click()} disabled={ruleExportStatus === "working"} aria-label="Nhập quy tắc ánh xạ từ Excel">{ruleExportStatus === "working" ? <LoaderCircle size={16} className="spin" /> : <UploadCloud size={16} />} Nhập Excel</button>
              <button type="button" className="rules-export-button" onClick={exportMappingRules} disabled={ruleExportStatus === "working" || !filteredRules.length} aria-label={`Xuất ${filteredRules.length} quy tắc ánh xạ ra Excel`}>{ruleExportStatus === "working" ? <LoaderCircle size={16} className="spin" /> : <Download size={16} />} {ruleExportStatus === "working" ? "Đang tạo…" : "Xuất Excel"}</button>
              <button aria-label="Chỉnh sửa trực tiếp các quy tắc"><PencilLine size={16} /> Chỉnh sửa trực tiếp</button>
            </div>
          </div>
          <datalist id="technical-system-codes">
            {TECHNICAL_SYSTEMS.map((item) => <option value={item.code} key={item.code}>{item.name}</option>)}
          </datalist>
          <div className="table-scroll">
            <table className="rules-table">
              <thead><tr><th>Revit Category</th><th>Bộ môn</th><th>Hệ thống</th><th>Parameter điều kiện</th><th>Giá trị điều kiện</th><th>Mã công tác BIM</th><th>Mã định mức/nhóm</th><th>Tên công tác</th><th>Parameter khối lượng</th><th>Công thức QS</th><th>ĐVT</th><th aria-label="Thao tác" /></tr></thead>
              <tbody>{visibleRules.map((rule) => {
                const technicalSystem = TECHNICAL_SYSTEM_BY_CODE.get(rule.systemCode || "");
                return <tr key={rule.id} className={rule.systemCode ? "system-rule" : "category-fallback-rule"}>
                  <td><input value={rule.category} onChange={(event) => updateRule(rule.id, "category", event.target.value)} aria-label="Revit Category" /></td>
                  <td><select className="rule-discipline-select" value={rule.discipline} onChange={(event) => updateRule(rule.id, "discipline", event.target.value)} aria-label={`Bộ môn của ${rule.code}`}>{ruleDisciplineOptions.slice(1).map((option) => <option key={option}>{option}</option>)}</select></td>
                  <td>
                    <div className="rule-system-cell">
                      <span className="system-color" style={{ background: systemRgbCss(technicalSystem?.rgb) }} aria-hidden="true" />
                      <input className="system-code-input" list="technical-system-codes" value={rule.systemCode || ""} onChange={(event) => updateRule(rule.id, "systemCode", event.target.value)} placeholder="Mã hệ" aria-label={`Mã hệ thống của ${rule.code}`} />
                      <input className="system-name-input" value={rule.systemName || ""} onChange={(event) => updateRule(rule.id, "systemName", event.target.value)} placeholder="Dự phòng theo Category" aria-label={`Tên hệ thống của ${rule.code}`} />
                    </div>
                  </td>
                  <td><input className="parameter-condition-input" value={rule.matchParameterNames || ""} onChange={(event) => updateRule(rule.id, "matchParameterNames", event.target.value)} placeholder="System Type|Name && Material && Pipe Schedule|Type" aria-label={`Parameter điều kiện của ${rule.code}`} /></td>
                  <td><input className="parameter-value-input" value={rule.matchParameterValues || ""} onChange={(event) => updateRule(rule.id, "matchParameterValues", event.target.value)} placeholder="CWS|Cold Water && PPR|PP-R && PN20" aria-label={`Giá trị điều kiện của ${rule.code}`} /></td>
                  <td><input className="code-input" value={rule.code} onChange={(event) => updateRule(rule.id, "code", event.target.value)} aria-label="Mã công tác BIM" /></td>
                  <td><input className="norm-code-input" value={rule.normCode} onChange={(event) => updateRule(rule.id, "normCode", event.target.value)} placeholder="Mã nhóm TT38" aria-label="Mã định mức hoặc nhóm" /></td>
                  <td><input value={rule.workItem} onChange={(event) => updateRule(rule.id, "workItem", event.target.value)} aria-label="Tên công tác" /></td>
                  <td><input value={rule.source} onChange={(event) => updateRule(rule.id, "source", event.target.value)} aria-label="Parameter khối lượng" /></td>
                  <td><input value={rule.formula} onChange={(event) => updateRule(rule.id, "formula", event.target.value)} aria-label="Công thức QS" /></td>
                  <td><input className="unit-input" value={rule.unit} onChange={(event) => updateRule(rule.id, "unit", event.target.value)} aria-label="Đơn vị tính" /></td>
                  <td><button className="delete-rule" onClick={() => { setRuleExportStatus("idle"); setRuleExportMessage(null); setRules((current) => current.filter((candidate) => candidate.id !== rule.id)); }} aria-label={`Xóa quy tắc ${rule.code}`}><Trash2 size={15} /></button></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <p className="rule-condition-help">Dùng <strong>|</strong> cho các giá trị tương đương và <strong>&amp;&amp;</strong> khi bắt buộc đồng thời, ví dụ: System <strong>&amp;&amp;</strong> Material <strong>&amp;&amp;</strong> Schedule/Type.</p>
          {filteredRules.length > 4 && <button className="show-more" onClick={() => setShowAllRules((current) => !current)}>{showAllRules ? "Thu gọn" : `Xem thêm ${filteredRules.length - 4} quy tắc`}<ChevronDown size={16} className={showAllRules ? "rotate" : ""} /></button>}
        </div>
      </section>

      <section className="result-section" id="workflow">
        <div className="section-heading compact">
          <div><span className="section-kicker">KẾT QUẢ ĐỊNH LƯỢNG</span><h2>Bảng BOQ tổng hợp</h2><p>Khối lượng giữ liên kết truy vết về Element ID, Category, System, Material, Schedule/Type, tầng, kích thước và mô tả.</p></div>
          {hasResult && <button type="button" className="button primary export-button" onClick={exportBoq} disabled={excelExportStatus === "working"}>{excelExportStatus === "working" ? <LoaderCircle size={17} className="spin" /> : <Download size={17} />} {excelExportStatus === "working" ? "Đang tạo Excel…" : "Xuất BOQ Excel"}</button>}
        </div>
        {!hasResult ? (
          <div className={`empty-result ${processing ? "processing" : ""}`}>
            {processing ? <>
              <span className="processing-icon"><LoaderCircle size={27} /></span>
              <div><strong>{sourceMode === "forma" ? "Đang truy vấn Autodesk Forma / AEC Data Model" : apsConfigured && models.length ? "Đang đọc mô hình bằng Autodesk APS dự phòng" : "Đang chạy quy trình mô phỏng"}</strong><p>{`${processingStages[processingStage]}${currentModel ? ` · ${currentModel}` : ""}${uploadProgress > 0 ? ` · ${uploadProgress}%` : ""}`}</p></div>
              <div className="progress-track"><span style={{ width: `${((processingStage + 1) / processingStages.length) * 100}%` }} /></div>
              <div className="stage-list">{processingStages.map((stage, index) => <span key={stage} className={index <= processingStage ? "done" : ""}>{index < processingStage ? <CheckCircle2 size={14} /> : <i>{index + 1}</i>}{stage}</span>)}</div>
            </> : <><span className="empty-icon"><FileSpreadsheet size={27} /></span><strong>BOQ sẽ xuất hiện tại đây</strong><p>Tải mô hình và nhấn “Phân tích mô hình”, hoặc chạy dữ liệu mẫu để kiểm tra giao diện kết quả.</p></>}
          </div>
        ) : (
          <div className="result-card">
            <div className="summary-grid">
              <div><span className="summary-icon teal"><Boxes size={19} /></span><p><strong>{resultElementCount.toLocaleString("vi-VN")}</strong><span>Phần tử đã đọc</span></p></div>
              <div><span className="summary-icon blue"><ClipboardList size={19} /></span><p><strong>{groupedBoqRows.length}</strong><span>{componentFilters.length ? "Dòng BOQ sau lọc & gom" : "Dòng BOQ sau gom"}</span></p></div>
              <div><span className="summary-icon green"><CheckCircle2 size={19} /></span><p><strong>{mappedCount}/{groupedBoqRows.length}</strong><span>Đã gán mã</span></p></div>
              <div><span className="summary-icon amber"><AlertTriangle size={19} /></span><p><strong>{reviewCount}</strong><span>Cần xác nhận</span></p></div>
            </div>
            <div className="result-toolbar">
              <label className="search-box"><Search size={17} /><input value={query} onChange={(event) => { setQuery(event.target.value); setResultPage(1); }} placeholder="Tìm mã, System, vật liệu, Schedule/Type, Element ID, tầng hoặc mô tả..." aria-label="Tìm trong BOQ" /></label>
              <div className="select-wrap compact-select"><Filter size={15} /><select value={discipline} onChange={(event) => { setDiscipline(event.target.value); setResultPage(1); }} aria-label="Lọc theo bộ môn"><option>Tất cả bộ môn</option>{boqDisciplines.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={15} /></div>
              <div className="select-wrap compact-select grouping-select"><Layers3 size={15} /><select value={groupingMode} onChange={(event) => { setGroupingMode(event.target.value as BoqGroupingMode); setResultPage(1); }} aria-label="Gom tổng BOQ theo"><option value="level-type">Gom theo Tầng + Type</option><option value="level">Gom theo Tầng</option><option value="type">Gom theo Type</option><option value="detail">Hiển thị chi tiết</option><option value="code">Gom theo mã công tác</option></select><ChevronDown size={15} /></div>
              <div className="component-filter" ref={componentFilterRef}>
                <button
                  className={`component-filter-trigger ${componentFilters.length ? "active" : ""}`}
                  onClick={() => setComponentFilterOpen((current) => !current)}
                  aria-expanded={componentFilterOpen}
                  aria-haspopup="dialog"
                >
                  <ListFilter size={16} />
                  <span>Bộ lọc cấu kiện</span>
                  {componentFilters.length > 0 && <b>{componentFilters.length}</b>}
                  {excludedElementCount > 0 && <small>Loại {excludedElementCount.toLocaleString("vi-VN")}</small>}
                  <ChevronDown size={14} className={componentFilterOpen ? "rotate" : ""} />
                </button>
                {componentFilterOpen && (
                  <div className="component-filter-panel" role="dialog" aria-label="Thiết lập bộ lọc cấu kiện BOQ">
                    <div className="component-filter-heading">
                      <div>
                        <strong>Lọc cấu kiện trước khi gom khối lượng</strong>
                        <p>Cấu kiện bị loại sẽ không tham gia tổng BOQ và file Excel.</p>
                      </div>
                      <button onClick={() => setComponentFilterOpen(false)} aria-label="Đóng bộ lọc"><X size={16} /></button>
                    </div>
                    <div className="component-filter-builder">
                      <label>
                        <span>Tác động</span>
                        <select value={componentFilterDraft.action} onChange={(event) => setComponentFilterDraft((current) => ({ ...current, action: event.target.value as BoqFilterAction }))}>
                          <option value="exclude">Loại khỏi BOQ</option>
                          <option value="include">Chỉ giữ lại</option>
                        </select>
                      </label>
                      <label>
                        <span>Trường dữ liệu</span>
                        <select value={componentFilterDraft.field} onChange={(event) => setComponentFilterDraft((current) => ({ ...current, field: event.target.value as BoqFilterField, value: "" }))}>
                          {boqFilterFieldOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </label>
                      <label>
                        <span>Điều kiện</span>
                        <select value={componentFilterDraft.operator} onChange={(event) => setComponentFilterDraft((current) => ({ ...current, operator: event.target.value as BoqFilterOperator }))}>
                          {boqFilterOperatorOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </label>
                      <label className="component-filter-value">
                        <span>Giá trị</span>
                        <input
                          value={componentFilterNeedsValue ? componentFilterDraft.value : ""}
                          onChange={(event) => setComponentFilterDraft((current) => ({ ...current, value: event.target.value }))}
                          onKeyDown={(event) => { if (event.key === "Enter") addComponentFilter(); }}
                          placeholder={componentFilterNeedsValue ? "Nhập hoặc chọn giá trị…" : "Không cần nhập"}
                          list="boq-filter-values"
                          disabled={!componentFilterNeedsValue}
                        />
                        <datalist id="boq-filter-values">
                          {componentFilterValueOptions.map((value) => <option key={value} value={value} />)}
                        </datalist>
                      </label>
                      <button className="add-component-filter" disabled={!canAddComponentFilter} onClick={addComponentFilter}><Plus size={15} /> Thêm điều kiện</button>
                    </div>
                    <p className="component-filter-help">Các điều kiện “Chỉ giữ” kết hợp đồng thời; cấu kiện khớp bất kỳ điều kiện “Loại bỏ” nào sẽ bị loại.</p>
                    {componentFilters.length > 0 ? (
                      <div className="active-component-filters">
                        <div><strong>Điều kiện đang áp dụng</strong><button onClick={clearComponentFilters}><Trash2 size={14} /> Xóa tất cả</button></div>
                        <ul>
                          {componentFilters.map((filter) => (
                            <li key={filter.id} className={filter.action}>
                              <span>{componentFilterRuleLabel(filter)}</span>
                              <button onClick={() => removeComponentFilter(filter.id)} aria-label={`Xóa điều kiện ${componentFilterRuleLabel(filter)}`}><X size={14} /></button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : <div className="component-filter-empty">Chưa có điều kiện lọc. Toàn bộ cấu kiện phù hợp quy tắc đang được tính.</div>}
                    <div className="component-filter-impact">
                      <span><strong>{sourceBoqRowsAfterFilters.length.toLocaleString("vi-VN")}</strong> dòng nguồn được giữ</span>
                      <span><strong>{excludedSourceRowCount.toLocaleString("vi-VN")}</strong> dòng nguồn bị loại</span>
                      <span><strong>{excludedElementCount.toLocaleString("vi-VN")}</strong> cấu kiện không tính khối lượng</span>
                    </div>
                  </div>
                )}
              </div>
              <button className="refresh-button" onClick={() => runProcessing(false)}><RefreshCw size={16} /> Chạy lại</button>
            </div>
            <div className="table-scroll">
              <table className="boq-table">
                <colgroup>
                  <col className="col-index" />
                  <col className="col-bim" />
                  <col className="col-norm" />
                  <col className="col-work" />
                  <col className="col-system" />
                  <col className="col-schedule" />
                  <col className="col-material" />
                  <col className="col-element-id" />
                  <col className="col-level" />
                  <col className="col-type" />
                  <col className="col-dimensions" />
                  <col className="col-description" />
                  <col className="col-discipline" />
                  <col className="col-unit" />
                  <col className="col-quantity" />
                  <col className="col-elements" />
                  <col className="col-status" />
                </colgroup>
                <thead><tr><th>STT</th><th>Mã BIM</th><th>Mã định mức/nhóm</th><th>Tên công tác</th><th>System MEPF</th><th>Schedule / Type</th><th>Vật liệu</th><th>Element ID</th><th>Tầng / Level</th><th>Type cấu kiện</th><th>Kích thước</th><th>Description / Mô tả</th><th>Bộ môn</th><th>ĐVT</th><th className="numeric">Khối lượng</th><th className="numeric">Cấu kiện</th><th>Trạng thái</th></tr></thead>
                <tbody>{visibleBoq.map((row, index) => (
                  <tr key={row.id}>
                    <td>{(safeResultPage - 1) * BOQ_TABLE_PAGE_SIZE + index + 1}</td>
                    <td><span className="boq-code">{row.code}</span></td>
                    <td><span className={`boq-code ${!row.normCode || row.normCode.startsWith("N/A") ? "pending" : ""}`}>{row.normCode || "Chưa xác định"}</span></td>
                    <td><strong>{row.workItem}</strong><small>Nguồn: {row.source}</small></td>
                    <td className="system-cell">
                      {row.systemCode ? <span className="system-badge"><i style={{ background: systemRgbCss(TECHNICAL_SYSTEM_BY_CODE.get(row.systemCode)?.rgb) }} />{row.systemCode}</span> : <span className="system-fallback">Theo Category</span>}
                      {row.systemName && <small>{row.systemName}</small>}
                      {row.sourceSystem && <small className="source-system">Nguồn: {row.sourceSystem}</small>}
                    </td>
                    <td className="schedule-cell">{row.scheduleType || "—"}</td>
                    <td className="material-cell">{row.material || "—"}</td>
                    <td className="element-id-cell" title={[...(row.elementIds || []), ...(row.externalIds || [])].join(" · ")}>
                      <strong>{row.elementIds?.[0] || row.externalIds?.[0] || "—"}</strong>
                      {(row.elementIds?.length || 0) > 1 && <small>+{(row.elementIds?.length || 0) - 1} Element ID</small>}
                      {row.externalIds?.[0] && <small>AEC/Unique ID có trong Excel</small>}
                    </td>
                    <td className={`level-cell ${!row.level || row.level === "Không xác định" ? "missing" : ""}`}>
                      <strong>{row.level && row.level !== "Không xác định" ? row.level : "Chưa gán Level"}</strong>
                      {row.level && row.level !== "Không xác định"
                        ? row.zone && row.zone !== "Không xác định" ? <small>Zone: {row.zone}</small> : null
                        : <small>Kiểm tra Level hoặc Host</small>}
                    </td>
                    <td className="type-cell"><strong>{row.elementType || "Chưa xác định"}</strong></td>
                    <td className="dimensions-cell">{row.dimensions || "Tổng hợp"}</td>
                    <td className="description-cell">{row.description || "Chưa có mô tả"}</td>
                    <td><span className={`discipline-tag ${row.discipline.toLowerCase().replaceAll(" ", "-")}`}>{row.discipline}</span></td>
                    <td>{row.unit}</td>
                    <td className="numeric quantity">{formatNumber(row.quantity)}</td>
                    <td className="numeric">{row.elementCount.toLocaleString("vi-VN")}</td>
                    <td><span className={`mapping-status ${row.status === "Đã ánh xạ" ? "mapped" : "warning"}`}>{row.status === "Đã ánh xạ" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}{row.status}</span></td>
                  </tr>
                ))}</tbody>
              </table>
              {!filteredBoq.length && (
                <div className="no-results">
                  {componentFilters.length && !groupedBoqRows.length
                    ? "Bộ lọc cấu kiện đã loại toàn bộ dòng BOQ. Hãy điều chỉnh hoặc xóa điều kiện lọc."
                    : groupedBoqRows.length
                    ? "Không có dòng BOQ phù hợp bộ lọc hiện tại."
                    : resultNotice || "Không tìm thấy công tác phù hợp."}
                </div>
              )}
            </div>
            {filteredBoq.length > BOQ_TABLE_PAGE_SIZE && (
              <nav className="result-pagination" aria-label="Phân trang kết quả BOQ">
                <span>
                  Hiển thị {(safeResultPage - 1) * BOQ_TABLE_PAGE_SIZE + 1}–{Math.min(safeResultPage * BOQ_TABLE_PAGE_SIZE, filteredBoq.length)} / {filteredBoq.length.toLocaleString("vi-VN")} dòng
                </span>
                <div>
                  <button disabled={safeResultPage === 1} onClick={() => setResultPage((page) => Math.max(1, page - 1))} aria-label="Trang BOQ trước"><ChevronLeft size={15} /> Trước</button>
                  <strong>Trang {safeResultPage}/{resultPageCount}</strong>
                  <button disabled={safeResultPage === resultPageCount} onClick={() => setResultPage((page) => Math.min(resultPageCount, page + 1))} aria-label="Trang BOQ tiếp theo">Tiếp <ChevronRight size={15} /></button>
                </div>
              </nav>
            )}
            <div className="result-footer">
              <p><ShieldCheck size={16} />Kết quả có {reviewCount} dòng cần QS xác nhận.{componentFilters.length ? ` Bộ lọc đã loại ${excludedElementCount.toLocaleString("vi-VN")} cấu kiện khỏi khối lượng.` : ""}</p>
              <div className="result-export-actions">
                {excelExportMessage && <span className={`excel-export-message ${excelExportStatus}`} role="status">{excelExportMessage}</span>}
                <button type="button" onClick={exportBoq} disabled={excelExportStatus === "working"}><FileSpreadsheet size={16} /> {excelExportStatus === "working" ? "Đang tạo file…" : "Tải file .XLSX"}</button>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="pipeline-section" aria-label="Quy trình xử lý dữ liệu">
        <div className="pipeline-copy"><span className="section-kicker">KIẾN TRÚC XỬ LÝ</span><h2>Minh bạch từ RVT đến từng dòng BOQ</h2><p>Mỗi khối lượng đều đi qua chuỗi kiểm tra thống nhất, giúp BIM Manager và QS đối chiếu được dữ liệu nguồn, công thức và kết quả cuối.</p></div>
        <div className="pipeline-steps">
          {[["01", "RVT 2024–2027", "Upload/publish trên Forma", FileText], ["02", "AEC Data Model", "GraphQL Category & Parameter", Cloud], ["03", "QS Rules", "Ánh xạ mã & công thức", Settings2], ["04", "BOQ Excel", "Tổng hợp & kiểm tra", FileSpreadsheet]].map(([number, title, description, Icon], index) => {
            const StepIcon = Icon as typeof FileText;
            return <div className="pipeline-step" key={String(title)}><span className="pipeline-number">{String(number)}</span><span className="pipeline-icon"><StepIcon size={21} /></span><strong>{String(title)}</strong><small>{String(description)}</small>{index < 3 && <ArrowRight size={18} className="pipeline-arrow" />}</div>;
          })}
        </div>
      </section>

      {showVersionWarning && (
        <div
          className="compatibility-backdrop"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setShowVersionWarning(false);
          }}
        >
          <section
            className="compatibility-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="compatibility-title"
          >
            <div className="compatibility-heading">
              <span className="compatibility-icon"><AlertTriangle size={23} /></span>
              <div>
                <span className="section-kicker">CẢNH BÁO PHIÊN BẢN</span>
                <h2 id="compatibility-title">Xác nhận trước khi phân tích</h2>
                <p>{sourceMode === "forma" && formaInputMode === "existing" ? "Mô hình đã có trên Forma phải được tạo AEC Data Model từ Revit 2024 trở lên." : "Hệ thống đã đọc thông tin phiên bản trực tiếp từ từng file RVT."}</p>
              </div>
              <button
                className="dialog-close"
                onClick={() => setShowVersionWarning(false)}
                aria-label="Đóng cảnh báo"
              >
                <X size={18} />
              </button>
            </div>

            <div className="compatibility-files">
              {sourceMode === "forma" && formaInputMode === "existing" && selectedFormaModel ? (
                <div className="compatibility-file">
                  <span className="selected-file-icon"><Cloud size={20} /></span>
                  <div><strong>{selectedFormaModel.name}</strong><small>{formaDiscipline} · Forma/AEC Data Model · {aecRegion}</small></div>
                  <span className="version-result supported"><strong>Revit 2024+</strong><small>AEC Data Model hỗ trợ</small></span>
                </div>
              ) : models.map((model) => (
                <div className="compatibility-file" key={model.id}>
                  <span className="selected-file-icon"><FileText size={20} /></span>
                  <div><strong>{model.file.name}</strong><small>{model.discipline} · {formatBytes(model.file.size)}</small></div>
                  <span className={`version-result ${model.compatibility}`}>
                    <strong>{model.revitVersion ? `Revit ${model.revitVersion}` : "Không xác định"}</strong>
                    <small>{revitCompatibilityLabel(model.compatibility)}</small>
                  </span>
                </div>
              ))}
            </div>

            {models.some((model) => model.revitVersion === 2027) && (
              <div className="compatibility-notice caution">
                <AlertTriangle size={18} />
                <p><strong>Revit 2027 được xử lý ở chế độ có cảnh báo.</strong><span>AEC Data Model nhận dữ liệu Revit 2024 trở lên, nhưng mô hình 2027 vẫn cần BIM Manager kiểm tra Category, quan hệ Level/Type, Parameter và khối lượng trước khi phát hành BOQ. Nếu dùng APS dự phòng, phạm vi Model Derivative được Autodesk công bố gần nhất mới xác nhận đến Revit 2026.</span></p>
              </div>
            )}
            {models.some((model) => !canProcessRevitVersion(model.revitVersion)) && (
              <div className="compatibility-notice blocked">
                <X size={18} />
                <p><strong>Có file ngoài phạm vi cho phép.</strong><span>Ứng dụng chỉ chạy khi tất cả file đã được nhận diện là Revit 2023–2027.</span></p>
              </div>
            )}
            {!models.some((model) => model.revitVersion === 2027 || !canProcessRevitVersion(model.revitVersion)) && (
              <div className="compatibility-notice supported">
                <ShieldCheck size={18} />
                <p><strong>{sourceMode === "forma" ? "Mô hình thuộc phạm vi AEC Data Model (Revit 2024+)." : "Các file thuộc phạm vi Revit 2023–2026."}</strong><span>Vẫn cần QS/BIM Manager kiểm tra dữ liệu tham số và kết quả định lượng trước khi phát hành.</span></p>
              </div>
            )}

            <p className="compatibility-source">Tham chiếu: <a href="https://aps.autodesk.com/developer/overview/aec-data-model-api" target="_blank" rel="noreferrer">Autodesk AEC Data Model API</a> · <a href="https://aps.autodesk.com/blog/revit-support-updates-model-derivative-api" target="_blank" rel="noreferrer">Model Derivative Revit Support</a>.</p>
            <div className="compatibility-actions">
              <button className="button secondary" autoFocus onClick={() => setShowVersionWarning(false)}>Quay lại kiểm tra</button>
              <button
                className="button primary"
                disabled={models.some((model) => !canProcessRevitVersion(model.revitVersion))}
                onClick={() => {
                  setShowVersionWarning(false);
                  void runProcessing(false, true);
                }}
              >
                Tôi đã hiểu, tiếp tục phân tích <ArrowRight size={17} />
              </button>
            </div>
          </section>
        </div>
      )}

      <footer>
        <div className="brand footer-brand"><span className="brand-mark" aria-hidden="true"><Boxes size={20} /></span><span><strong>BIM BOQ</strong><small>QS AUTOMATION</small></span></div>
        <div className="footer-copy">
          <p>Trích xuất khối lượng có kiểm soát cho đội ngũ BIM & QS.</p>
          <span>Phiên bản MVP · Hỗ trợ Revit 2023–2027</span>
        </div>
        <div className="ip-ownership">
          <span>Sở hữu trí tuệ</span>
          <strong>Nguyễn Văn Nguyên · <a href="tel:0912817378">0912817378</a></strong>
          <small>BIM Team · Công ty TNHH OneCAD Viet Nam</small>
        </div>
      </footer>
    </main>
  );
}
