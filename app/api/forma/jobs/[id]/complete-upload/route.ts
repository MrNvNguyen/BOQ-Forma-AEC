import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../../db";
import { extractionJobs } from "../../../../../../db/schema";
import {
  autodeskAuthErrorResponse,
  getAutodeskAccessToken,
} from "../../../../../../lib/autodesk-oauth";
import {
  AecDataModelError,
  completeDataManagementUpload,
  createDataManagementItem,
} from "../../../../../../lib/forma";
import { jsonError, parseJson } from "../../../../../../lib/http";
import {
  accessDeniedResponse,
  getAuthenticatedUserEmail,
} from "../../../../../../lib/runtime";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  try {
    const ownerEmail = getAuthenticatedUserEmail(request);
    const input = await parseJson<{ uploadKey?: string }>(request);
    if (!input.uploadKey) return jsonError("uploadKey là bắt buộc.");
    const db = await getDb();
    const [job] = await db
      .select()
      .from(extractionJobs)
      .where(
        and(
          eq(extractionJobs.id, id),
          eq(extractionJobs.ownerEmail, ownerEmail),
        ),
      )
      .limit(1);
    if (!job || job.sourceMode !== "forma") {
      return jsonError("Forma job not found.", 404, "JOB_NOT_FOUND");
    }
    if (!job.autodeskDataProjectId || !job.autodeskFolderId) {
      return jsonError(
        "Job thiếu thông tin dự án/thư mục Forma.",
        422,
        "FORMA_JOB_SCOPE_MISSING",
      );
    }
    const { accessToken } = await getAutodeskAccessToken(request);
    await completeDataManagementUpload(
      accessToken,
      job.inputObjectKey,
      input.uploadKey,
    );
    const item = await createDataManagementItem(
      accessToken,
      job.autodeskDataProjectId,
      job.autodeskFolderId,
      job.inputObjectKey,
      job.originalFileName,
    );
    await db
      .update(extractionJobs)
      .set({
        status: "waiting-aec",
        progress: 12,
        autodeskItemId: item.itemId,
        autodeskFileUrn: item.fileUrn,
        apsWorkItemId: `aec-pending:${item.fileUrn}`,
        errorMessage: null,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(extractionJobs.id, id));
    return Response.json({
      job: { id, status: "waiting-aec", progress: 12 },
    });
  } catch (error) {
    const db = await getDb().catch(() => null);
    if (db) {
      await db
        .update(extractionJobs)
        .set({
          status: "failed",
          errorMessage:
            error instanceof Error
              ? error.message
              : "Không thể hoàn tất upload Forma.",
          updatedAt: new Date().toISOString(),
        })
        .where(eq(extractionJobs.id, id))
        .catch(() => undefined);
    }
    return (
      accessDeniedResponse(error) ||
      autodeskAuthErrorResponse(error) ||
      jsonError(
        error instanceof Error
          ? error.message
          : "Không thể hoàn tất upload Forma.",
        error instanceof AecDataModelError ? error.status : 500,
        error instanceof AecDataModelError ? error.code : "FORMA_UPLOAD_COMPLETE_FAILED",
      )
    );
  }
}
