import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { qsRules } from "../../../db/schema";
import { chunkForD1Insert } from "../../../lib/d1-batching";
import { DEFAULT_QS_RULES } from "../../../lib/default-qs-rules";
import { jsonError, parseJson } from "../../../lib/http";
import {
  accessDeniedResponse,
  getAuthenticatedUserEmail,
} from "../../../lib/runtime";

type RuleInput = {
  id?: string;
  ruleSet?: string;
  category?: string;
  familyPattern?: string;
  typePattern?: string;
  systemCode?: string;
  systemName?: string;
  matchParameterNames?: string;
  matchParameterValues?: string;
  parameterName?: string;
  workCode?: string;
  normCode?: string | null;
  workName?: string;
  discipline?: string;
  formula?: string;
  unit?: string;
  factor?: number;
  priority?: number;
  enabled?: boolean;
};

type RuleRequest = RuleInput & { rules?: RuleInput[] };

function databaseErrorSummary(error: unknown) {
  let current = error;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!(current instanceof Error) || !current.cause) break;
    current = current.cause;
  }
  if (!(current instanceof Error)) return "Unknown database error";
  const firstLine = current.message.split("\n", 1)[0];
  return firstLine.toLowerCase().startsWith("failed query")
    ? current.name
    : firstLine.slice(0, 240);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const ruleSet = url.searchParams.get("ruleSet") || "tt38-2026-v1";
  try {
    const ownerEmail = getAuthenticatedUserEmail(request);
    const db = await getDb();
    let rules = await db
      .select()
      .from(qsRules)
      .where(and(eq(qsRules.ownerEmail, ownerEmail), eq(qsRules.ruleSet, ruleSet)))
      .orderBy(asc(qsRules.priority));
    const existingCodes = new Set(rules.map((item) => item.workCode));
    const missingRules = DEFAULT_QS_RULES.filter(
      (item) => !existingCodes.has(item.workCode),
    );
    if (missingRules.length) {
      const values = missingRules.map((rule) => ({
        id: crypto.randomUUID(),
        ownerEmail,
        ruleSet,
        category: rule.category,
        familyPattern: rule.familyPattern || null,
        typePattern: rule.typePattern || null,
        systemCode: rule.systemCode || null,
        systemName: rule.systemName || null,
        matchParameterNames: rule.matchParameterNames || null,
        matchParameterValues: rule.matchParameterValues || null,
        parameterName: rule.parameterName,
        workCode: rule.workCode,
        normCode: rule.normCode,
        workName: rule.workName,
        discipline: rule.discipline,
        formula: rule.formula,
        unit: rule.unit,
        factor: rule.factor,
        priority: rule.priority,
        enabled: true,
      }));
      for (const batch of chunkForD1Insert(values, 21)) {
        await db.insert(qsRules).values(batch);
      }
      rules = await db
        .select()
        .from(qsRules)
        .where(and(eq(qsRules.ownerEmail, ownerEmail), eq(qsRules.ruleSet, ruleSet)))
        .orderBy(asc(qsRules.priority));
    }
    if (ruleSet === "tt38-2026-v1") {
      const defaultsByCode = new Map(
        DEFAULT_QS_RULES.map((item) => [item.workCode, item.normCode]),
      );
      const rulesNeedingNormCode = rules.filter((item) => {
        const current = item.normCode?.trim();
        return defaultsByCode.has(item.workCode) &&
          (!current || current.toLocaleLowerCase("vi") === "chờ pdf");
      });
      for (const existing of rulesNeedingNormCode) {
        await db
          .update(qsRules)
          .set({
            normCode: defaultsByCode.get(existing.workCode),
            updatedAt: new Date().toISOString(),
          })
          .where(eq(qsRules.id, existing.id));
      }
      if (rulesNeedingNormCode.length) {
        rules = await db
          .select()
          .from(qsRules)
          .where(and(eq(qsRules.ownerEmail, ownerEmail), eq(qsRules.ruleSet, ruleSet)))
          .orderBy(asc(qsRules.priority));
      }
    }
    return Response.json({ rules });
  } catch (error) {
    const accessResponse = accessDeniedResponse(error);
    if (accessResponse) return accessResponse;
    console.error("Unable to initialize QS rules", databaseErrorSummary(error));
    return jsonError(
      "Không thể khởi tạo bộ quy tắc QS. Vui lòng tải lại trang.",
      500,
    );
  }
}

export async function PUT(request: Request) {
  try {
    const ownerEmail = getAuthenticatedUserEmail(request);
    const db = await getDb();
    const payload = await parseJson<RuleRequest>(request);
    const inputs = payload.rules?.length ? payload.rules : [payload];
    const invalid = inputs.find(
      (input) =>
        !input.category ||
        !input.parameterName ||
        !input.workCode ||
        !input.workName ||
        !input.formula ||
        !input.unit ||
        !input.discipline,
    );
    if (invalid) {
      return jsonError("Rule is missing required fields.");
    }
    const incompleteSystemCondition = inputs.find(
      (input) =>
        Boolean(input.matchParameterNames?.trim()) !==
        Boolean(input.matchParameterValues?.trim()),
    );
    if (incompleteSystemCondition) {
      return jsonError(
        "Quy tắc hệ thống phải có đủ Parameter nhận diện và giá trị nhận diện.",
      );
    }

    let changedCount = 0;
    let lastId = "";
    const ruleSets = [...new Set(inputs.map((input) => input.ruleSet || "tt38-2026-v1"))];
    for (const ruleSet of ruleSets) {
      const setInputs = inputs.filter(
        (input) => (input.ruleSet || "tt38-2026-v1") === ruleSet,
      );
      const existingRules = await db
        .select()
        .from(qsRules)
        .where(and(eq(qsRules.ownerEmail, ownerEmail), eq(qsRules.ruleSet, ruleSet)));
      const existingByCode = new Map(
        existingRules.map((item) => [item.workCode, item]),
      );
      const insertValues: Array<typeof qsRules.$inferInsert> = [];

      for (const input of setInputs) {
        const existing = existingByCode.get(input.workCode!);
        const id = existing?.id || crypto.randomUUID();
        lastId = id;
        const values = {
        category: input.category!,
        familyPattern: input.familyPattern || null,
        typePattern: input.typePattern || null,
        systemCode: input.systemCode?.trim() || null,
        systemName: input.systemName?.trim() || null,
        matchParameterNames: input.matchParameterNames?.trim() || null,
        matchParameterValues: input.matchParameterValues?.trim() || null,
        parameterName: input.parameterName!,
        workCode: input.workCode!,
        normCode: input.normCode?.trim() || null,
        workName: input.workName!,
        discipline: input.discipline!,
        formula: input.formula!,
        unit: input.unit!,
        factor: input.factor ?? 1,
        priority: input.priority ?? 100,
        enabled: input.enabled ?? true,
        updatedAt: new Date().toISOString(),
      };

        if (!existing) {
          insertValues.push({ id, ownerEmail, ruleSet, ...values });
          changedCount += 1;
          continue;
        }
        const changed =
          existing.category !== values.category ||
          existing.familyPattern !== values.familyPattern ||
          existing.typePattern !== values.typePattern ||
          existing.systemCode !== values.systemCode ||
          existing.systemName !== values.systemName ||
          existing.matchParameterNames !== values.matchParameterNames ||
          existing.matchParameterValues !== values.matchParameterValues ||
          existing.parameterName !== values.parameterName ||
          existing.normCode !== values.normCode ||
          existing.workName !== values.workName ||
          existing.discipline !== values.discipline ||
          existing.formula !== values.formula ||
          existing.unit !== values.unit ||
          existing.factor !== values.factor ||
          existing.priority !== values.priority ||
          existing.enabled !== values.enabled;
        if (!changed) continue;
        await db.update(qsRules).set(values).where(eq(qsRules.id, id));
        changedCount += 1;
      }
      for (const batch of chunkForD1Insert(insertValues, 21)) {
        await db.insert(qsRules).values(batch);
      }
    }
    return Response.json({ saved: true, id: lastId, changedCount });
  } catch (error) {
    const accessResponse = accessDeniedResponse(error);
    if (accessResponse) return accessResponse;
    console.error("Unable to save QS rules", databaseErrorSummary(error));
    return jsonError(
      "Không thể lưu bộ quy tắc QS. Vui lòng tải lại trang và thử lại.",
      500,
    );
  }
}
