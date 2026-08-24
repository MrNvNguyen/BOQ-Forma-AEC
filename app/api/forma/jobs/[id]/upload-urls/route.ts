import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../../db";
import { extractionJobs } from "../../../../../../db/schema";
import {
  autodeskAuthErrorResponse,
  getAutodeskAccessToken,
} from "../../../../../../lib/autodesk-oauth";
import {
  AecDataModelError,
  getDataManagementUploadUrls,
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
    const input = await parseJson<{
      uploadKey?: string;
      firstPart?: number;
      totalParts?: number;
    }>(request);
    if (!input.uploadKey || !input.firstPart || !input.totalParts) {
      return jsonError("uploadKey, firstPart và totalParts là bắt buộc.");
    }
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
    if (job.status !== "uploading") {
      return jsonError("Job không còn nhận dữ liệu tải lên.", 409);
    }
    const { accessToken } = await getAutodeskAccessToken(request);
    const upload = await getDataManagementUploadUrls(
      accessToken,
      job.inputObjectKey,
      input.uploadKey,
      input.firstPart,
      input.totalParts,
    );
    return Response.json({ upload });
  } catch (error) {
    return (
      accessDeniedResponse(error) ||
      autodeskAuthErrorResponse(error) ||
      jsonError(
        error instanceof Error ? error.message : "Không thể cấp URL upload Forma.",
        error instanceof AecDataModelError ? error.status : 500,
        error instanceof AecDataModelError ? error.code : "FORMA_UPLOAD_URL_FAILED",
      )
    );
  }
}
