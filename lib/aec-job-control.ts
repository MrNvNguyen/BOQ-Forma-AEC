export const AEC_JOB_LEASE_MS = 120_000;

const AEC_JOB_LEASE_PREFIX = "AEC_BUSY:";

export function createAecJobLeaseMarker(
  now = Date.now(),
  leaseMs = AEC_JOB_LEASE_MS,
) {
  return `${AEC_JOB_LEASE_PREFIX}${now + leaseMs}`;
}

export function parseAecJobLeaseExpiry(value: string | null | undefined) {
  const match = value?.match(/^AEC_BUSY:(\d+)$/);
  if (!match) return null;
  const expiresAt = Number(match[1]);
  return Number.isFinite(expiresAt) ? expiresAt : null;
}

export function isAecJobLeaseActive(
  value: string | null | undefined,
  now = Date.now(),
) {
  const expiresAt = parseAecJobLeaseExpiry(value);
  return expiresAt !== null && expiresAt > now;
}

export function aecJobLeaseRetryAfterSeconds(
  value: string | null | undefined,
  now = Date.now(),
) {
  const expiresAt = parseAecJobLeaseExpiry(value);
  if (expiresAt === null || expiresAt <= now) return 2;
  return Math.max(2, Math.min(8, Math.ceil((expiresAt - now) / 1_000)));
}

export function isObjectStorageRateLimited(error: unknown) {
  const candidate = error as
    | { code?: unknown; message?: unknown; cause?: unknown }
    | null
    | undefined;
  const code = String(candidate?.code ?? "");
  const message =
    error instanceof Error
      ? error.message
      : typeof candidate?.message === "string"
        ? candidate.message
        : String(error ?? "");
  const cause = candidate?.cause ? String(candidate.cause) : "";
  const detail = `${message} ${cause}`.toLowerCase();

  return (
    code === "10058" ||
    detail.includes("(10058)") ||
    detail.includes("reduce your rate of simultaneous reads on the same object")
  );
}
