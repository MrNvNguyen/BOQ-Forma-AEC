import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { extractionJobs } from "../../../db/schema";
import { createOssUploadSession, isApsConfigured } from "../../../lib/aps";
import { jsonError, parseJson, safeFileName } from "../../../lib/http";
import {
  getJobApiContractError,
  normalizeRevitVersionInput,
} from "../../../lib/job-contract";
import { canProcessRevitVersion } from "../../../lib/revit-version";
import {
  encodeRuleScope,
  isModelDiscipline,
  type ModelDiscipline,
} from "../../../lib/rule-scope";
import {
  accessDeniedResponse,
  getAuthenticatedUserEmail,
} from "../../../lib/runtime";

type CreateJobInput = {
  clientContractVersion?: number;
  fileName?: string;
  fileSize?: number;
  revitVersion?: number | string;
  compatibilityAcknowledged?: boolean;
  ruleSet?: string;
  discipline?: ModelDiscipline;
};

export async function GET(request: Request) {
  try {
    const ownerEmail = getAuthenticatedUserEmail(request);
    const db = await getDb();
    const jobs = await db
      .select()
      .from(extractionJobs)
      .where(eq(extractionJobs.ownerEmail, ownerEmail))
      .orderBy(desc(extractionJobs.createdAt))
      .limit(25);
    return Response.json({ jobs });
  } catch (error) {
    const accessResponse = accessDeniedResponse(error);
    if (accessResponse) return accessResponse;
    return jsonError(
      error instanceof Error ? error.message : "Unable to list jobs.",
      500,
      "JOB_LIST_FAILED",
    );
  }
}

export async function POST(request: Request) {
  try {
    const ownerEmail = getAuthenticatedUserEmail(request);
    const input = await parseJson<CreateJobInput>(request);
    const contractError = getJobApiContractError(input.clientContractVersion);
    if (contractError) {
      return jsonError(
        contractError.message,
        contractError.status,
        contractError.code,
      );
    }
    const fileName = input.fileName?.trim() || "";
    const fileSize = Number(input.fileSize || 0);
    const revitVersion = normalizeRevitVersionInput(input.revitVersion);
    if (!fileName.toLowerCase().endsWith(".rvt")) {
      return jsonError("Only .RVT files are accepted.");
    }
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 2 * 1024 ** 3) {
      return jsonError("File size must be between 1 byte and 2 GB.");
    }
    if (revitVersion === null || !canProcessRevitVersion(revitVersion)) {
      return jsonError(
        "Không xác định được phiên bản Revit 2023–2027 hợp lệ.",
        422,
        "REVIT_VERSION_UNSUPPORTED",
      );
    }
    if (input.compatibilityAcknowledged !== true) {
      return jsonError(
        "Phải xác nhận cảnh báo tương thích phiên bản trước khi phân tích.",
        428,
        "REVIT_COMPATIBILITY_ACK_REQUIRED",
      );
    }
    if (input.discipline && !isModelDiscipline(input.discipline)) {
      return jsonError("Model discipline is invalid.");
    }
    if (!(await isApsConfigured())) {
      return jsonError(
        "Autodesk Platform Services credentials are not configured yet.",
        503,
        "APS_NOT_CONFIGURED",
      );
    }

    const jobId = crypto.randomUUID();
    const cleanedName = safeFileName(fileName);
    const inputObjectKey = `jobs/${jobId}/input/${cleanedName}`;
    const outputObjectKey = `jobs/${jobId}/output/result.json`;
    const upload = await createOssUploadSession(inputObjectKey, fileSize);
    const db = await getDb();
    await db.insert(extractionJobs).values({
      id: jobId,
      ownerEmail,
      originalFileName: fileName,
      inputObjectKey,
      outputObjectKey,
      fileSize,
      revitVersion: String(revitVersion),
      ruleSet: encodeRuleScope(
        input.ruleSet || "tt38-2026-v1",
        input.discipline || null,
      ),
      status: "uploading",
      progress: 5,
    });

    return Response.json(
      {
        job: { id: jobId, status: "uploading", progress: 5 },
        upload,
      },
      { status: 201 },
    );
  } catch (error) {
    const accessResponse = accessDeniedResponse(error);
    if (accessResponse) return accessResponse;
    return jsonError(
      error instanceof Error ? error.message : "Unable to create job.",
      500,
      "JOB_CREATE_FAILED",
    );
  }
}
