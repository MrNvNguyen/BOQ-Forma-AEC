export const EXCEL_MAX_CELL_TEXT_LENGTH = 32_767;

const EXCEL_SAFE_CELL_TEXT_LENGTH = 30_000;

export function uniqueExcelIdentifiers(
  values: Array<string | null | undefined> | null | undefined,
) {
  return [
    ...new Set(
      (values || [])
        .map((value) => String(value || "").trim())
        .filter(Boolean),
    ),
  ];
}

/**
 * Excel limits each cell to 32,767 characters. Aggregated BOQ rows can contain
 * thousands of element identifiers, so the summary sheet links to a dedicated
 * trace sheet instead of producing an invalid workbook.
 */
export function identifiersForExcelCell(
  values: Array<string | null | undefined> | null | undefined,
  traceSheetName = "Truy vết ID",
) {
  const identifiers = uniqueExcelIdentifiers(values);
  if (!identifiers.length) return "";

  const joined = identifiers.join(" | ");
  if (joined.length <= EXCEL_SAFE_CELL_TEXT_LENGTH) return joined;

  return `${identifiers.length.toLocaleString("vi-VN")} ID — xem sheet ${traceSheetName}`;
}

export function identifierTraceLength(
  elementIds: Array<string | null | undefined> | null | undefined,
  externalIds: Array<string | null | undefined> | null | undefined,
) {
  return Math.max(
    uniqueExcelIdentifiers(elementIds).length,
    uniqueExcelIdentifiers(externalIds).length,
  );
}
