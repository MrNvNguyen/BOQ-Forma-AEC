import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { extractionJobs } from "../../../../../db/schema";
import { getResultDownloadUrl } from "../../../../../lib/aps";
import { jsonError } from "../../../../../lib/http";
import { getStoredJobResult } from "../../../../../lib/result-storage";
import {
  accessDeniedResponse,
  getAuthenticatedUserEmail,
} from "../../../../../lib/runtime";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  try {
    const ownerEmail = getAuthenticatedUserEmail(request);
    const db = await getDb();
    const [job] = await db
      .select()
      .from(extractionJobs)
      .where(and(eq(extractionJobs.id, id), eq(extractionJobs.ownerEmail, ownerEmail)))
      .limit(1);
    if (!job) return jsonError("Job not found.", 404, "JOB_NOT_FOUND");
    if (job.status !== "completed") {
      return jsonError("The result is not ready yet.", 409, "RESULT_NOT_READY");
    }
    if (job.resultJson) {
      return new Response(job.resultJson, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "private, no-store",
        },
      });
    }
    const storedResult = await getStoredJobResult(job.outputObjectKey);
    if (storedResult) {
      return new Response(storedResult.body, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "private, no-store",
          "Content-Length": String(storedResult.size),
        },
      });
    }
    const url = await getResultDownloadUrl(job.outputObjectKey);
    const response = await fetch(url);
    if (!response.ok) return jsonError("Unable to download APS result.", 502);
    return new Response(response.body, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    const accessResponse = accessDeniedResponse(error);
    if (accessResponse) return accessResponse;
    console.error(
      "RESULT_READ_FAILED",
      error instanceof Error
        ? { name: error.name, message: error.message.slice(0, 1_000) }
        : { name: "UnknownError" },
    );
    return jsonError(
      "Không thể tải kết quả phân tích đã lưu. Vui lòng chạy lại mô hình.",
      500,
      "RESULT_READ_FAILED",
    );
  }
}
