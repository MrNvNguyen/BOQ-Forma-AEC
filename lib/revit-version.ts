export const MIN_SUPPORTED_REVIT_VERSION = 2023;
export const MAX_SUPPORTED_REVIT_VERSION = 2027;
export const MAX_VERIFIED_APS_REVIT_VERSION = 2026;

export type RevitCompatibility =
  | "supported"
  | "caution"
  | "unsupported"
  | "unknown";

export function classifyRevitVersion(
  version: number | null,
): RevitCompatibility {
  if (version === null) return "unknown";
  if (version === MAX_SUPPORTED_REVIT_VERSION) return "caution";
  if (
    version >= MIN_SUPPORTED_REVIT_VERSION &&
    version <= MAX_VERIFIED_APS_REVIT_VERSION
  ) {
    return "supported";
  }
  return "unsupported";
}

function versionFromText(value: string) {
  const patterns = [
    /\bFormat\s*:\s*(20\d{2})\b/i,
    /\bAutodesk\s+Revit\D{0,24}(20\d{2})\b/i,
    /\bRVT\s*(20\d{2})\b/i,
  ];
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (!match) continue;
    const version = Number(match[1]);
    if (Number.isInteger(version)) return version;
  }
  return null;
}

export function detectRevitVersionFromBytes(bytes: Uint8Array) {
  for (const offset of [0, 1]) {
    const availableLength = bytes.byteLength - offset;
    const evenLength = availableLength - (availableLength % 2);
    if (evenLength <= 0) continue;
    const unicodeText = new TextDecoder("utf-16le").decode(
      bytes.subarray(offset, offset + evenLength),
    );
    const unicodeVersion = versionFromText(unicodeText);
    if (unicodeVersion !== null) return unicodeVersion;
  }

  const asciiText = new TextDecoder("windows-1252").decode(bytes);
  return versionFromText(asciiText);
}

export async function detectRevitVersion(file: Blob) {
  const header = await file.slice(0, Math.min(file.size, 4 * 1024 * 1024)).arrayBuffer();
  return detectRevitVersionFromBytes(new Uint8Array(header));
}

export function revitCompatibilityLabel(compatibility: RevitCompatibility) {
  switch (compatibility) {
    case "supported":
      return "Tương thích Revit 2023–2026";
    case "caution":
      return "Cần xác nhận Revit 2027";
    case "unsupported":
      return "Ngoài phạm vi 2023–2027";
    default:
      return "Chưa xác định phiên bản";
  }
}

export function canProcessRevitVersion(version: number | null) {
  return ["supported", "caution"].includes(classifyRevitVersion(version));
}
