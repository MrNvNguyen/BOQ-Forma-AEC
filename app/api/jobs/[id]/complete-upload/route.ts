import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { extractionJobs, qsRules } from "../../../../../db/schema";
import { completeOssUpload, submitRevitWorkItem } from "../../../../../lib/aps";
import { jsonError, parseJson } from "../../../../../lib/http";
import {
  filterRulesByModelDiscipline,
  parseRuleScope,
} from "../../../../../lib/rule-scope";
import {
  accessDeniedResponse,
  getAuthenticatedUserEmail,
} from "../../../../../lib/runtime";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  try {
    const ownerEmail = getAuthenticatedUserEmail(request);
    const db = await getDb();
    const payload = await parseJson<{ uploadKey?: string }>(request);
    if (!payload.uploadKey) return jsonError("uploadKey is required.");

    const [job] = await db
      .select()
      .from(extractionJobs)
      .where(and(eq(extractionJobs.id, id), eq(extractionJobs.ownerEmail, ownerEmail)))
      .limit(1);
    if (!job) return jsonError("Job not found.", 404, "JOB_NOT_FOUND");

    const uploadedObject = await completeOssUpload(job.inputObjectKey, payload.uploadKey);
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
    const workItem = await submitRevitWorkItem(
      job.inputObjectKey,
      job.outputObjectKey,
      id,
      scope.ruleSet,
      job.revitVersion,
      rules,
      uploadedObject.objectId,
    );
    await db
      .update(extractionJobs)
      .set({
        status: "pending",
        progress: 15,
        apsWorkItemId: workItem.id,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(extractionJobs.id, id));

    return Response.json({
      job: { id, status: "pending", progress: 15, workItemId: workItem.id },
    });
  } catch (error) {
    const accessResponse = accessDeniedResponse(error);
    if (accessResponse) return accessResponse;
    const db = await getDb().catch(() => null);
    if (db) {
      await db
        .update(extractionJobs)
        .set({
          status: "failed",
          errorMessage:
            error instanceof Error ? error.message : "Upload finalization failed.",
          updatedAt: new Date().toISOString(),
        })
        .where(eq(extractionJobs.id, id))
        .catch(() => undefined);
    }
    return jsonError(
      error instanceof Error ? error.message : "Upload finalization failed.",
      500,
      "UPLOAD_COMPLETE_FAILED",
    );
  }
}
