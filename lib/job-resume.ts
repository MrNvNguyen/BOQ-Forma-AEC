export const ACTIVE_JOB_STORAGE_KEY = "bim-boq-active-job-v1";
export const ACTIVE_JOB_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const JOB_STALL_TIMEOUT_MS = 30 * 60 * 1000;
export const MAX_CONSECUTIVE_JOB_STATUS_FAILURES = 30;

export type ActiveJobCheckpoint = {
  jobId: string;
  fallbackDiscipline: string;
  sourceLabel: string;
  modelLabel: string;
  startedAt: number;
};

type JobProgressSnapshot = {
  status?: string;
  progress?: number;
  aecCategory?: string;
  aecProcessedCount?: number;
};

const supportedDisciplines = new Set([
  "Kiến trúc",
  "Kết cấu",
  "MEP",
  "HVAC",
  "Điện",
  "Cấp thoát nước",
  "PCCC",
]);

export function parseActiveJobCheckpoint(
  serialized: string | null,
  now = Date.now(),
): ActiveJobCheckpoint | null {
  if (!serialized) return null;
  try {
    const value = JSON.parse(serialized) as Partial<ActiveJobCheckpoint>;
    if (
      typeof value.jobId !== "string" ||
      !/^[0-9a-f-]{20,}$/i.test(value.jobId) ||
      typeof value.fallbackDiscipline !== "string" ||
      !supportedDisciplines.has(value.fallbackDiscipline) ||
      typeof value.sourceLabel !== "string" ||
      !value.sourceLabel.trim() ||
      typeof value.modelLabel !== "string" ||
      !value.modelLabel.trim() ||
      typeof value.startedAt !== "number" ||
      !Number.isFinite(value.startedAt) ||
      value.startedAt > now + 60_000 ||
      now - value.startedAt > ACTIVE_JOB_MAX_AGE_MS
    ) {
      return null;
    }
    return {
      jobId: value.jobId,
      fallbackDiscipline: value.fallbackDiscipline,
      sourceLabel: value.sourceLabel,
      modelLabel: value.modelLabel,
      startedAt: value.startedAt,
    };
  } catch {
    return null;
  }
}

export function jobStatusRetryDelayMs(consecutiveFailures: number) {
  const safeFailures = Math.max(1, Math.floor(consecutiveFailures));
  return Math.min(30_000, safeFailures * 2_000);
}

export function jobProgressSignature(job: JobProgressSnapshot) {
  return [
    job.status || "",
    Math.max(0, Number(job.progress) || 0),
    job.aecCategory || "",
    Math.max(0, Number(job.aecProcessedCount) || 0),
  ].join("|");
}
