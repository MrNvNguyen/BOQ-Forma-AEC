import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { extractionJobs } from "../../../../../db/schema";
import { getMoreOssUploadUrls } from "../../../../../lib/aps";
import { jsonError, parseJson } from "../../../../../lib/http";
import {
  accessDeniedResponse,
  getAuthenticatedUserEmail,
} from "../../../../../lib/runtime";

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
      return jsonError("uploadKey, firstPart and totalParts are required.");
    }
    const db = await getDb();
    const [job] = await db
      .select()
      .from(extractionJobs)
      .where(and(eq(extractionJobs.id, id), eq(extractionJobs.ownerEmail, ownerEmail)))
      .limit(1);
    if (!job) return jsonError("Job not found.", 404, "JOB_NOT_FOUND");
    if (job.status !== "uploading") {
      return jsonError("Job is not accepting upload parts.", 409);
    }
    const upload = await getMoreOssUploadUrls(
      job.inputObjectKey,
      input.uploadKey,
      input.firstPart,
      input.totalParts,
    );
    return Response.json({ upload });
  } catch (error) {
    const accessResponse = accessDeniedResponse(error);
    if (accessResponse) return accessResponse;
    return jsonError(
      error instanceof Error ? error.message : "Unable to create upload URLs.",
      500,
      "UPLOAD_URL_FAILED",
    );
  }
}
