export type BoqGroupingMode =
  | "detail"
  | "level-type"
  | "level"
  | "type"
  | "code";

export type GroupableBoqRow = {
  id: number;
  code: string;
  normCode?: string;
  workItem: string;
  discipline: string;
  unit: string;
  quantity: number;
  elementCount: number;
  source: string;
  systemCode?: string;
  systemName?: string;
  sourceSystem?: string;
  scheduleType?: string;
  material?: string;
  status: string;
  level?: string;
  zone?: string;
  elementType?: string;
  dimensions?: string;
  dimensionParameters?: object;
  description?: string;
  elementIds?: string[];
  externalIds?: string[];
};

const STATUS_PRIORITY: Record<string, number> = {
  "Đã ánh xạ": 0,
  "Cần xác nhận thông số": 1,
  "Cần kiểm tra": 2,
};

function mergeText(
  current: string | undefined,
  incoming: string | undefined,
  multipleLabel: string,
) {
  const left = current?.trim() || "";
  const right = incoming?.trim() || "";
  if (!left) return right;
  if (!right || left === right) return left;
  return multipleLabel;
}

function groupingKey(row: GroupableBoqRow, mode: BoqGroupingMode) {
  const base = [
    row.code,
    row.normCode || "",
    row.workItem,
    row.discipline,
    row.unit,
    row.systemCode || "",
    row.sourceSystem || "",
    row.scheduleType || "",
    row.material || "",
  ];
  if (mode === "level-type") {
    base.push(row.level || "", row.elementType || "");
  } else if (mode === "level") {
    base.push(row.level || "");
  } else if (mode === "type") {
    base.push(row.elementType || "");
  }
  return base.join("|");
}

export function groupBoqRows<T extends GroupableBoqRow>(
  rows: readonly T[],
  mode: BoqGroupingMode,
): T[] {
  if (mode === "detail") {
    return rows.map((row, index) => ({ ...row, id: index + 1 }));
  }

  const groups = new Map<string, T>();
  for (const row of rows) {
    const key = groupingKey(row, mode);
    const current = groups.get(key);
    if (!current) {
      groups.set(key, { ...row, id: groups.size + 1 });
      continue;
    }

    const currentPriority = STATUS_PRIORITY[current.status] ?? 0;
    const incomingPriority = STATUS_PRIORITY[row.status] ?? 0;
    groups.set(key, {
      ...current,
      quantity: Math.round((current.quantity + row.quantity) * 1_000_000) / 1_000_000,
      elementCount: current.elementCount + row.elementCount,
      source: mergeText(current.source, row.source, "Nhiều Category"),
      systemCode: mergeText(current.systemCode, row.systemCode, "Nhiều hệ"),
      systemName: mergeText(
        current.systemName,
        row.systemName,
        "Nhiều hệ thống",
      ),
      sourceSystem: mergeText(
        current.sourceSystem,
        row.sourceSystem,
        "Nhiều System nguồn",
      ),
      scheduleType: mergeText(
        current.scheduleType,
        row.scheduleType,
        "Nhiều Schedule/Type",
      ),
      material: mergeText(
        current.material,
        row.material,
        "Nhiều vật liệu",
      ),
      level: mergeText(current.level, row.level, "Nhiều tầng"),
      zone: mergeText(current.zone, row.zone, "Nhiều Zone"),
      elementType: mergeText(current.elementType, row.elementType, "Nhiều Type"),
      dimensions: mergeText(
        current.dimensions,
        row.dimensions,
        "Nhiều kích thước",
      ),
      dimensionParameters: undefined,
      description: mergeText(
        current.description,
        row.description,
        "Nhiều mô tả",
      ),
      elementIds: [
        ...new Set([...(current.elementIds || []), ...(row.elementIds || [])]),
      ],
      externalIds: [
        ...new Set([...(current.externalIds || []), ...(row.externalIds || [])]),
      ],
      status:
        incomingPriority > currentPriority ? row.status : current.status,
    } as T);
  }

  return [...groups.values()].map((row, index) => ({ ...row, id: index + 1 }));
}
