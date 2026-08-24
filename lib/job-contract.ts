export const JOB_API_CONTRACT_VERSION = 3;
export const JOB_CLIENT_REFRESH_MESSAGE =
  "Ứng dụng trên trình duyệt đang dùng phiên bản cũ. Vui lòng nhấn Ctrl+F5 để tải lại trang rồi chọn lại file RVT.";

export function isCurrentJobApiContract(value: unknown) {
  return Number(value) === JOB_API_CONTRACT_VERSION;
}

export function getJobApiContractError(value: unknown) {
  if (isCurrentJobApiContract(value)) return null;
  return {
    code: "CLIENT_REFRESH_REQUIRED",
    message: JOB_CLIENT_REFRESH_MESSAGE,
    status: 409,
  } as const;
}

export function normalizeRevitVersionInput(value: unknown) {
  if (typeof value === "number") {
    return Number.isInteger(value) ? value : null;
  }

  if (typeof value !== "string") return null;
  const match = value.trim().match(/(?:Revit\s*)?(20\d{2})/i);
  if (!match) return null;
  const version = Number(match[1]);
  return Number.isInteger(version) ? version : null;
}
