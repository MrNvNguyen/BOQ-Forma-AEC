import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { extractionJobs, qsRules } from "../../../../db/schema";
import {
  autodeskAuthErrorResponse,
  getAutodeskAccessToken,
} from "../../../../lib/autodesk-oauth";
import {
  ApsPropertiesPendingError,
  getModelDerivativeResult,
  getWorkItemStatus,
  retryModelDerivativeWorkItem,
  type WorkItemResponse,
} from "../../../../lib/aps";
import { jsonError } from "../../../../lib/http";
import {
  AecDataModelError,
  AEC_QUERIES_PER_TICK,
  aecElementPageLimit,
  aecRuleCategories,
  buildAecPageResult,
  getAecElementPage,
  getElementGroupExtractionStatusAtTip,
  mergeAecBoqResults,
  normalizeAecRegion,
  isTransientAecDataModelError,
  type AecBoqResult,
} from "../../../../lib/forma";
import {
  aecJobLeaseRetryAfterSeconds,
  createAecJobLeaseMarker,
  isAecJobLeaseActive,
  isObjectStorageRateLimited,
} from "../../../../lib/aec-job-control";
import {
  getStoredJobResult,
  storeJobResultJson,
} from "../../../../lib/result-storage";
import {
  filterRulesByModelDiscipline,
  parseRuleScope,
} from "../../../../lib/rule-scope";
import {
  accessDeniedResponse,
  getAuthenticatedUserEmail,
} from "../../../../lib/runtime";

type RouteContext = { params: Promise<{ id: string }> };
const APS_RETRY_DELAY_MS = 20_000;
const APS_MAX_AUTOMATIC_RETRIES = 1;
const APS_PROPERTIES_RETRY_DELAY_MS = 5_000;

async function readPartialAecResult(objectKey: string) {
  const stored = await getStoredJobResult(objectKey);
  if (!stored) return null;
  try {
    return JSON.parse(await stored.text()) as AecBoqResult;
  } catch {
    return null;
  }
}

async function claimAecJobLease(
  job: typeof extractionJobs.$inferSelect,
  db: Awaited<ReturnType<typeof getDb>>,
) {
  const now = Date.now();
  if (isAecJobLeaseActive(job.errorMessage, now)) {
    return {
      acquired: false as const,
      marker: null,
      retryAfterSeconds: aecJobLeaseRetryAfterSeconds(job.errorMessage, now),
    };
  }

  const marker = createAecJobLeaseMarker(now);
  const updatedAt = new Date(now).toISOString();
  const claimed = await db
    .update(extractionJobs)
    .set({
      status: job.status === "waiting-aec" ? "waiting-aec" : "processing",
      progress:
        job.status === "failed" ? Math.min(job.progress, 95) : job.progress,
      errorMessage: marker,
      updatedAt,
    })
    .where(
      and(
        eq(extractionJobs.id, job.id),
        eq(extractionJobs.updatedAt, job.updatedAt),
      ),
    )
    .returning({ id: extractionJobs.id });

  if (!claimed.length) {
    return {
      acquired: false as const,
      marker: null,
      retryAfterSeconds: 3,
    };
  }
  return {
    acquired: true as const,
    marker,
    updatedAt,
    retryAfterSeconds: 0,
  };
}

async function releaseAecJobLease(
  jobId: string,
  marker: string,
  db: Awaited<ReturnType<typeof getDb>>,
) {
  try {
    await db
      .update(extractionJobs)
      .set({ errorMessage: null, updatedAt: new Date().toISOString() })
      .where(
        and(
          eq(extractionJobs.id, jobId),
          eq(extractionJobs.errorMessage, marker),
        ),
      );
  } catch (error) {
    console.warn(
      "AEC_JOB_LEASE_RELEASE_FAILED",
      error instanceof Error ? error.message.slice(0, 500) : "Unknown error",
    );
  }
}

async function processFormaJob(
  request: Request,
  job: typeof extractionJobs.$inferSelect,
  db: Awaited<ReturnType<typeof getDb>>,
  ownerEmail: string,
) {
  if (job.status === "completed") {
    return Response.json({ job });
  }
  if (
    job.status === "failed" &&
    !isObjectStorageRateLimited(job.errorMessage) &&
    !isTransientAecDataModelError(job.errorMessage)
  ) {
    return Response.json({ job });
  }

  const lease = await claimAecJobLease(job, db);
  if (!lease.acquired) {
    return Response.json({
      job: {
        ...job,
        status: "processing",
        progress: Math.min(job.progress, 95),
        errorMessage: null,
        aecStatus: "busy",
        retryAfterSeconds: lease.retryAfterSeconds,
      },
    });
  }

  try {
    const { accessToken } = await getAutodeskAccessToken(request);
    const region = normalizeAecRegion(job.aecRegion);
    let elementGroupId = job.aecElementGroupId;

    if (!elementGroupId) {
      if (!job.autodeskFileUrn || !job.autodeskDataProjectId) {
        throw new AecDataModelError(
          "Phiên Forma thiếu File URN hoặc Project ID để theo dõi AEC Data Model.",
          { code: "AEC_EXTRACTION_SCOPE_MISSING", status: 422 },
        );
      }
      const extraction = await getElementGroupExtractionStatusAtTip(
        accessToken,
        region,
        job.autodeskFileUrn,
        job.autodeskDataProjectId,
      );
      if (extraction.status === "FAILED") {
        const message =
          extraction.details ||
          "Forma không tạo được AEC Data Model cho phiên bản RVT này.";
        await db
          .update(extractionJobs)
          .set({
            status: "failed",
            progress: 100,
            errorMessage: message,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(extractionJobs.id, job.id));
        return Response.json({
          job: {
            ...job,
            status: "failed",
            progress: 100,
            errorMessage: message,
          },
        });
      }
      elementGroupId = extraction.elementGroup?.id || null;
      if (extraction.status !== "SUCCESS" || !elementGroupId) {
        await db
          .update(extractionJobs)
          .set({
            status: "waiting-aec",
            progress: 18,
            errorMessage: null,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(extractionJobs.id, job.id));
        return Response.json({
          job: {
            ...job,
            status: "waiting-aec",
            progress: 18,
            errorMessage: null,
            aecStatus: "extracting",
          },
        });
      }
      await db
        .update(extractionJobs)
        .set({
          status: "processing",
          progress: 20,
          aecElementGroupId: elementGroupId,
          errorMessage: lease.marker,
          updatedAt: lease.updatedAt,
        })
        .where(eq(extractionJobs.id, job.id));
    }

    const scope = parseRuleScope(job.ruleSet);
    const elementPageLimit = aecElementPageLimit(scope.discipline);
    const allRules = await db
      .select()
      .from(qsRules)
      .where(
        and(
          eq(qsRules.ownerEmail, ownerEmail),
          eq(qsRules.ruleSet, scope.ruleSet),
          eq(qsRules.enabled, true),
        ),
      );
    const rules = filterRulesByModelDiscipline(allRules, scope.discipline);
    const categories = aecRuleCategories(rules);
    if (!categories.length) {
      throw new AecDataModelError(
        "Bộ quy tắc đang chọn không có Revit Category để truy vấn.",
        { code: "AEC_RULE_CATEGORIES_EMPTY", status: 422 },
      );
    }

    let categoryIndex = Math.max(0, job.aecCategoryIndex || 0);
    let cursor = job.aecCursor || null;
    let processedCount = Math.max(0, job.aecProcessedCount || 0);
    let accumulated = await readPartialAecResult(job.outputObjectKey);
    let tickPoints = 0;
    let lastCategory =
      categories[Math.min(categoryIndex, categories.length - 1)];

    for (
      let queryIndex = 0;
      queryIndex < AEC_QUERIES_PER_TICK && categoryIndex < categories.length;
      queryIndex += 1
    ) {
      const category = categories[categoryIndex];
      lastCategory = category;
      const page = await getAecElementPage(
        accessToken,
        region,
        elementGroupId,
        category,
        cursor,
        elementPageLimit,
      );
      tickPoints += page.points;
      processedCount += page.elements.length;
      accumulated = mergeAecBoqResults(
        accumulated,
        buildAecPageResult(
          page.elements,
          rules,
          job.originalFileName,
          job.revitVersion,
          page.points,
          category,
        ),
      );
      if (page.cursor) {
        cursor = page.cursor;
      } else {
        categoryIndex += 1;
        cursor = null;
      }
    }

    if (accumulated) {
      await storeJobResultJson(job.outputObjectKey, JSON.stringify(accumulated));
    }

    if (categoryIndex >= categories.length) {
      const finalResult =
        accumulated ||
        buildAecPageResult(
          [],
          rules,
          job.originalFileName,
          job.revitVersion,
        );
      await storeJobResultJson(job.outputObjectKey, JSON.stringify(finalResult));
      await db
        .update(extractionJobs)
        .set({
          status: "completed",
          progress: 100,
          aecCursor: null,
          aecCategoryIndex: categoryIndex,
          aecProcessedCount: processedCount,
          errorMessage: null,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(extractionJobs.id, job.id));
      return Response.json({
        job: {
          ...job,
          status: "completed",
          progress: 100,
          errorMessage: null,
          aecStatus: "success",
          aecProcessedCount: processedCount,
          aecPointValue: finalResult.summary.aecPointValue,
        },
      });
    }

    const progress = Math.min(
      95,
      20 + Math.round((categoryIndex / categories.length) * 75),
    );
    await db
      .update(extractionJobs)
      .set({
        status: "processing",
        progress,
        aecCursor: cursor,
        aecCategoryIndex: categoryIndex,
        aecProcessedCount: processedCount,
        errorMessage: null,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(extractionJobs.id, job.id));
    return Response.json({
      job: {
        ...job,
        status: "processing",
        progress,
        errorMessage: null,
        aecStatus: "querying",
        aecCategory: lastCategory,
        aecProcessedCount: processedCount,
        aecPointValue: tickPoints,
      },
    });
  } finally {
    await releaseAecJobLease(job.id, lease.marker, db);
  }
}

function parseRetryState(errorMessage: string | null) {
  const match = errorMessage?.match(/^APS_RETRY:(\d+):(\d+)$/);
  if (!match) return null;
  return { attempt: Number(match[1]), startedAt: Number(match[2]) };
}

function parsePropertiesPendingState(errorMessage: string | null) {
  const match = errorMessage?.match(/^APS_PROPERTIES_PENDING:(\d+)$/);
  return match ? Number(match[1]) : null;
}

function isRetryableDerivativeFailure(aps: WorkItemResponse) {
  return (
    aps.errorCode === "TranslationWorker-InternalFailure" &&
    Boolean(aps.errorMessage?.toLowerCase().includes("fail to download"))
  );
}

function apsFailureMessage(aps: WorkItemResponse) {
  if (isRetryableDerivativeFailure(aps)) {
    return "APS không tải được RVT vào Translation Worker sau khi đã tự thử lại. File đã được tải lên đầy đủ; vui lòng chạy lại sau ít phút.";
  }
  const detail = [aps.errorCode, aps.errorMessage].filter(Boolean).join(": ");
  return detail ? `APS: ${detail}` : `APS status: ${aps.status}`;
}

function progressForStatus(status: string) {
  switch (status.toLowerCase()) {
    case "pending":
      return 20;
    case "inprogress":
      return 55;
    case "success":
      return 100;
    case "failedlimitprocessingtime":
    case "failedinstructions":
    case "failedextraction":
    case "failedupload":
    case "failed":
    case "timeout":
      return 100;
    default:
      return 35;
  }
}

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

    if (job.sourceMode === "forma") {
      try {
        return await processFormaJob(request, job, db, ownerEmail);
      } catch (error) {
        if (isObjectStorageRateLimited(error)) {
          return Response.json({
            job: {
              ...job,
              status: "processing",
              progress: Math.min(job.progress, 95),
              errorMessage: null,
              aecStatus: "storage-rate-limited",
              retryAfterSeconds: 8,
            },
          });
        }
        if (
          error instanceof AecDataModelError &&
          error.code === "AEC_RATE_LIMITED"
        ) {
          return Response.json({
            job: {
              ...job,
              status: "processing",
              errorMessage: null,
              aecStatus: "rate-limited",
              retryAfterSeconds: error.retryAfterSeconds || 5,
            },
          });
        }
        if (isTransientAecDataModelError(error)) {
          return Response.json({
            job: {
              ...job,
              status: "processing",
              progress: Math.min(job.progress, 95),
              errorMessage: null,
              aecStatus: "upstream-retrying",
              retryAfterSeconds:
                error instanceof AecDataModelError
                  ? error.retryAfterSeconds || 8
                  : 8,
            },
          });
        }
        const authResponse = autodeskAuthErrorResponse(error);
        if (authResponse) return authResponse;
        const message =
          error instanceof Error
            ? error.message
            : "Không thể đọc AEC Data Model từ Forma.";
        await db
          .update(extractionJobs)
          .set({
            status: "failed",
            progress: 100,
            errorMessage: message,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(extractionJobs.id, id));
        return Response.json({
          job: { ...job, status: "failed", progress: 100, errorMessage: message },
        });
      }
    }

    if (job.apsWorkItemId && !["completed", "failed"].includes(job.status)) {
      const retryState = parseRetryState(job.errorMessage);
      const propertiesPendingAt = parsePropertiesPendingState(job.errorMessage);
      if (
        retryState &&
        Date.now() - retryState.startedAt < APS_RETRY_DELAY_MS
      ) {
        return Response.json({
          job: {
            ...job,
            status: "processing",
            progress: 40,
            errorMessage: null,
            apsStatus: "retrying",
          },
        });
      }
      if (
        propertiesPendingAt &&
        Date.now() - propertiesPendingAt < APS_PROPERTIES_RETRY_DELAY_MS
      ) {
        return Response.json({
          job: {
            ...job,
            status: "processing",
            progress: 90,
            errorMessage: null,
            apsStatus: "extracting-properties",
          },
        });
      }

      const aps = await getWorkItemStatus(job.apsWorkItemId);
      const success = aps.status.toLowerCase() === "success";
      const failed =
        aps.status.toLowerCase().startsWith("failed") ||
        aps.status.toLowerCase() === "timeout";
      const status = success ? "completed" : failed ? "failed" : "processing";
      const progress = progressForStatus(aps.status);

      if (
        failed &&
        job.apsWorkItemId.startsWith("md:") &&
        isRetryableDerivativeFailure(aps) &&
        (retryState?.attempt || 0) < APS_MAX_AUTOMATIC_RETRIES
      ) {
        await retryModelDerivativeWorkItem(job.apsWorkItemId);
        const attempt = (retryState?.attempt || 0) + 1;
        const retryMarker = `APS_RETRY:${attempt}:${Date.now()}`;
        await db
          .update(extractionJobs)
          .set({
            status: "processing",
            progress: 40,
            errorMessage: retryMarker,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(extractionJobs.id, id));
        return Response.json({
          job: {
            ...job,
            status: "processing",
            progress: 40,
            errorMessage: null,
            apsStatus: "retrying",
          },
        });
      }

      if (success && job.apsWorkItemId.startsWith("md:")) {
        const scope = parseRuleScope(job.ruleSet);
        const allRules = await db
          .select()
          .from(qsRules)
          .where(
            and(
              eq(qsRules.ownerEmail, ownerEmail),
              eq(qsRules.ruleSet, scope.ruleSet),
              eq(qsRules.enabled, true),
            ),
          );
        const rules = filterRulesByModelDiscipline(allRules, scope.discipline);
        let result: Awaited<ReturnType<typeof getModelDerivativeResult>>;
        try {
          result = {
            ...(await getModelDerivativeResult(job.apsWorkItemId, rules)),
            revitVersion: job.revitVersion,
          };
        } catch (error) {
          if (!(error instanceof ApsPropertiesPendingError)) throw error;
          const pendingMarker = `APS_PROPERTIES_PENDING:${Date.now()}`;
          await db
            .update(extractionJobs)
            .set({
              status: "processing",
              progress: 90,
              errorMessage: pendingMarker,
              updatedAt: new Date().toISOString(),
            })
            .where(eq(extractionJobs.id, id));
          return Response.json({
            job: {
              ...job,
              status: "processing",
              progress: 90,
              errorMessage: null,
              apsStatus: "extracting-properties",
            },
          });
        }
        const resultJson = JSON.stringify(result);
        await storeJobResultJson(job.outputObjectKey, resultJson);
        await db
          .update(extractionJobs)
          .set({
            status: "completed",
            progress: 100,
            resultJson: null,
            errorMessage: null,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(extractionJobs.id, id));
        return Response.json({
          job: { ...job, status: "completed", progress: 100, apsStatus: aps.status },
        });
      }

      await db
        .update(extractionJobs)
        .set({
          status,
          progress,
          errorMessage: failed
            ? apsFailureMessage(aps)
            : retryState
              ? job.errorMessage
              : null,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(extractionJobs.id, id));
      return Response.json({
        job: {
          ...job,
          status,
          progress,
          errorMessage: failed ? apsFailureMessage(aps) : null,
          apsStatus: aps.status,
        },
      });
    }

    return Response.json({ job });
  } catch (error) {
    const accessResponse = accessDeniedResponse(error);
    if (accessResponse) return accessResponse;
    console.error(
      "JOB_READ_FAILED",
      error instanceof Error
        ? { name: error.name, message: error.message.slice(0, 1_000) }
        : { name: "UnknownError" },
    );
    return jsonError(
      "Không thể hoàn tất lưu kết quả phân tích. Vui lòng chạy lại mô hình sau ít phút.",
      500,
      "JOB_READ_FAILED",
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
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
    await db.delete(extractionJobs).where(eq(extractionJobs.id, id));
    return Response.json({ deleted: true });
  } catch (error) {
    const accessResponse = accessDeniedResponse(error);
    if (accessResponse) return accessResponse;
    return jsonError(
      error instanceof Error ? error.message : "Unable to delete job.",
      500,
      "JOB_DELETE_FAILED",
    );
  }
}
