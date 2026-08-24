import { getDb } from "../../../../db";
import { extractionJobs } from "../../../../db/schema";
import {
  autodeskAuthErrorResponse,
  getAutodeskAccessToken,
} from "../../../../lib/autodesk-oauth";
import {
  AecDataModelError,
  createDataManagementStorage,
  createDataManagementUploadSession,
  normalizeAecRegion,
} from "../../../../lib/forma";
import { jsonError, parseJson, safeFileName } from "../../../../lib/http";
import {
  getJobApiContractError,
  normalizeRevitVersionInput,
} from "../../../../lib/job-contract";
import {
  encodeRuleScope,
  isModelDiscipline,
  type ModelDiscipline,
} from "../../../../lib/rule-scope";
import {
  accessDeniedResponse,
  getAuthenticatedUserEmail,
} from "../../../../lib/runtime";

type CreateFormaJobInput = {
  clientContractVersion?: number;
  mode?: "existing" | "upload";
  region?: string;
  hubId?: string;
  dataManagementHubId?: string;
  projectId?: string;
  dataManagementProjectId?: string;
  folderId?: string;
  elementGroupId?: string;
  fileUrn?: string;
  fileName?: string;
  fileSize?: number;
  revitVersion?: number | string;
  ruleSet?: string;
  discipline?: ModelDiscipline;
};

export async function POST(request: Request) {
  try {
    const ownerEmail = getAuthenticatedUserEmail(request);
    const { accessToken } = await getAutodeskAccessToken(request);
    const input = await parseJson<CreateFormaJobInput>(request);
    const contractError = getJobApiContractError(input.clientContractVersion);
    if (contractError) {
      return jsonError(
        contractError.message,
        contractError.status,
        contractError.code,
      );
    }
    const mode = input.mode === "upload" ? "upload" : "existing";
    const region = normalizeAecRegion(input.region);
    const fileName = input.fileName?.trim() || "Revit model";
    const projectId = input.projectId?.trim() || "";
    const dataManagementProjectId =
      input.dataManagementProjectId?.trim() || "";
    if (!projectId || !dataManagementProjectId) {
      return jsonError(
        "Hãy chọn đầy đủ Forma Hub và dự án trước khi phân tích.",
        400,
        "FORMA_PROJECT_REQUIRED",
      );
    }
    if (input.discipline && !isModelDiscipline(input.discipline)) {
      return jsonError("Model discipline is invalid.");
    }

    const jobId = crypto.randomUUID();
    const outputObjectKey = `jobs/${jobId}/output/result.json`;
    const ruleScope = encodeRuleScope(
      input.ruleSet || "tt38-2026-v1",
      input.discipline || null,
    );
    const db = await getDb();

    if (mode === "existing") {
      const elementGroupId = input.elementGroupId?.trim();
      if (!elementGroupId) {
        return jsonError(
          "Hãy chọn mô hình đã có AEC Data Model.",
          400,
          "AEC_ELEMENT_GROUP_REQUIRED",
        );
      }
      await db.insert(extractionJobs).values({
        id: jobId,
        ownerEmail,
        originalFileName: fileName,
        inputObjectKey: `forma:${elementGroupId}`,
        outputObjectKey,
        fileSize: 0,
        revitVersion: String(input.revitVersion || "2024+"),
        ruleSet: ruleScope,
        status: "processing",
        progress: 15,
        sourceMode: "forma",
        autodeskHubId: input.hubId?.trim() || null,
        autodeskProjectId: projectId,
        autodeskDataProjectId: dataManagementProjectId,
        autodeskFileUrn: input.fileUrn?.trim() || null,
        aecRegion: region,
        aecElementGroupId: elementGroupId,
        aecCategoryIndex: 0,
        aecProcessedCount: 0,
      });
      return Response.json(
        { job: { id: jobId, status: "processing", progress: 15 } },
        { status: 201 },
      );
    }

    if (!fileName.toLowerCase().endsWith(".rvt")) {
      return jsonError("Chỉ chấp nhận file .RVT.");
    }
    const fileSize = Number(input.fileSize || 0);
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > 2 * 1024 ** 3) {
      return jsonError("Dung lượng file phải từ 1 byte đến 2 GB.");
    }
    const revitVersion = normalizeRevitVersionInput(input.revitVersion);
    if (revitVersion === null || revitVersion < 2024 || revitVersion > 2027) {
      return jsonError(
        "Forma AEC Data Model chỉ nhận luồng BOQ Revit 2024–2027. Với Revit 2023 hãy dùng APS trực tiếp.",
        422,
        "FORMA_REVIT_VERSION_UNSUPPORTED",
      );
    }
    const folderId = input.folderId?.trim();
    if (!folderId) {
      return jsonError(
        "Hãy chọn thư mục đích trên Forma.",
        400,
        "FORMA_FOLDER_REQUIRED",
      );
    }
    const storageId = await createDataManagementStorage(
      accessToken,
      dataManagementProjectId,
      folderId,
      safeFileName(fileName),
    );
    const upload = await createDataManagementUploadSession(
      accessToken,
      storageId,
      fileSize,
    );
    await db.insert(extractionJobs).values({
      id: jobId,
      ownerEmail,
      originalFileName: fileName,
      inputObjectKey: storageId,
      outputObjectKey,
      fileSize,
      revitVersion: String(revitVersion),
      ruleSet: ruleScope,
      status: "uploading",
      progress: 5,
      sourceMode: "forma",
      autodeskHubId: input.hubId?.trim() || null,
      autodeskProjectId: projectId,
      autodeskDataProjectId: dataManagementProjectId,
      autodeskFolderId: folderId,
      aecRegion: region,
      aecCategoryIndex: 0,
      aecProcessedCount: 0,
    });
    return Response.json(
      { job: { id: jobId, status: "uploading", progress: 5 }, upload },
      { status: 201 },
    );
  } catch (error) {
    return (
      accessDeniedResponse(error) ||
      autodeskAuthErrorResponse(error) ||
      jsonError(
        error instanceof Error ? error.message : "Không thể tạo phiên Forma.",
        error instanceof AecDataModelError ? error.status : 500,
        error instanceof AecDataModelError ? error.code : "FORMA_JOB_CREATE_FAILED",
      )
    );
  }
}
