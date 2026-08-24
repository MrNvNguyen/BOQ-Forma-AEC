import {
  buildModelDerivativeResult,
  enrichPropertiesWithObjectTree,
  type ApsExtractionRule,
  type ModelDerivativeObjectTreeNode,
  type ModelDerivativeProperty,
} from "./model-derivative-boq";
import { getRuntimeEnv } from "./runtime";

const APS_BASE_URL = "https://developer.api.autodesk.com";
const STORAGE_SCOPES = [
  "bucket:read",
  "bucket:create",
  "data:read",
  "data:write",
  "data:create",
];
const DERIVATIVE_SCOPES = ["data:read", "data:write", "viewables:read"];

type ApsToken = {
  access_token: string;
  expires_in: number;
  token_type: string;
};

export type WorkItemResponse = {
  id: string;
  status: string;
  reportUrl?: string;
  stats?: Record<string, unknown>;
  errorCode?: string;
  errorMessage?: string;
};

type OssObjectDetails = {
  bucketKey?: string;
  objectId?: string;
  objectKey?: string;
  sha1?: string;
  size?: number;
};

type DerivativeMessage = {
  type?: string;
  code?: string;
  message?: string;
};

type DerivativeManifestNode = {
  status?: string;
  progress?: string;
  messages?: DerivativeMessage[];
  derivatives?: DerivativeManifestNode[];
};

type DerivativeView = {
  guid: string;
  name?: string;
  role?: string;
  type?: string;
  phaseNames?: string;
};

const MAX_PREFERRED_PROPERTY_VIEWS = 4;
const MAX_FALLBACK_PROPERTY_VIEWS = 6;

export class ApsPropertiesPendingError extends Error {
  constructor() {
    super("APS is still preparing model properties.");
    this.name = "ApsPropertiesPendingError";
  }
}

type ApsConfig = {
  clientId: string;
  clientSecret: string;
  bucketKey: string;
  activityId?: string;
};

async function getApsConfig(): Promise<ApsConfig> {
  const runtime = await getRuntimeEnv();
  const required = {
    clientId: runtime.APS_CLIENT_ID,
    clientSecret: runtime.APS_CLIENT_SECRET,
    bucketKey: runtime.APS_BUCKET_KEY,
  };
  const missing = Object.entries(required)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length) {
    throw new Error(`APS is not configured: ${missing.join(", ")}.`);
  }
  return {
    clientId: required.clientId!,
    clientSecret: required.clientSecret!,
    bucketKey: required.bucketKey!,
    activityId: runtime.APS_ACTIVITY_ID || undefined,
  };
}

async function apsFetch<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${APS_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`APS ${response.status}: ${detail.slice(0, 400)}`);
  }
  return (await response.json()) as T;
}

export async function getApsToken(scopes: string[]) {
  const { clientId, clientSecret } = await getApsConfig();
  const credentials = btoa(`${clientId}:${clientSecret}`);
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    scope: scopes.join(" "),
  });
  const response = await fetch(`${APS_BASE_URL}/authentication/v2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!response.ok) {
    throw new Error(`APS authentication failed (${response.status}).`);
  }
  return (await response.json()) as ApsToken;
}

async function ensureOssBucket(token: string, bucketKey: string) {
  const detailsPath = `/oss/v2/buckets/${encodeURIComponent(bucketKey)}/details`;
  const details = await fetch(`${APS_BASE_URL}${detailsPath}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (details.ok) return;
  if (details.status !== 404) {
    const detail = await details.text();
    throw new Error(`APS ${details.status}: ${detail.slice(0, 400)}`);
  }
  await apsFetch<Record<string, unknown>>("/oss/v2/buckets", token, {
    method: "POST",
    body: JSON.stringify({ bucketKey, policyKey: "transient" }),
  });
}

export async function createOssUploadSession(
  objectKey: string,
  fileSize: number,
) {
  const { bucketKey } = await getApsConfig();
  const token = await getApsToken(STORAGE_SCOPES);
  await ensureOssBucket(token.access_token, bucketKey);
  const partSize = 8 * 1024 * 1024;
  const totalParts = Math.max(1, Math.ceil(fileSize / partSize));
  const parts = Math.min(totalParts, 25);
  const data = await apsFetch<{ uploadKey: string; urls: string[] }>(
    `/oss/v2/buckets/${encodeURIComponent(bucketKey)}/objects/${encodeURIComponent(
      objectKey,
    )}/signeds3upload?parts=${parts}&firstPart=1&minutesExpiration=10`,
    token.access_token,
  );
  return {
    bucketKey,
    objectKey,
    uploadKey: data.uploadKey,
    urls: data.urls,
    partSize,
    totalParts,
    firstPart: 1,
    nextPart: parts < totalParts ? parts + 1 : null,
    expiresInMinutes: 10,
  };
}

export async function getMoreOssUploadUrls(
  objectKey: string,
  uploadKey: string,
  firstPart: number,
  totalParts: number,
) {
  const { bucketKey } = await getApsConfig();
  const token = await getApsToken(STORAGE_SCOPES);
  const parts = Math.min(25, totalParts - firstPart + 1);
  if (parts <= 0) throw new Error("No remaining upload parts.");
  const data = await apsFetch<{ uploadKey: string; urls: string[] }>(
    `/oss/v2/buckets/${encodeURIComponent(bucketKey)}/objects/${encodeURIComponent(
      objectKey,
    )}/signeds3upload?parts=${parts}&firstPart=${firstPart}&uploadKey=${encodeURIComponent(
      uploadKey,
    )}&minutesExpiration=10`,
    token.access_token,
  );
  return {
    uploadKey: data.uploadKey,
    urls: data.urls,
    firstPart,
    nextPart: firstPart + parts <= totalParts ? firstPart + parts : null,
  };
}

export async function completeOssUpload(objectKey: string, uploadKey: string) {
  const { bucketKey } = await getApsConfig();
  const token = await getApsToken(STORAGE_SCOPES);
  return apsFetch<OssObjectDetails>(
    `/oss/v2/buckets/${encodeURIComponent(bucketKey)}/objects/${encodeURIComponent(
      objectKey,
    )}/signeds3upload`,
    token.access_token,
    {
      method: "POST",
      headers: { "x-ads-meta-Content-Type": "application/octet-stream" },
      body: JSON.stringify({ uploadKey }),
    },
  );
}

function objectUrn(bucketKey: string, objectKey: string) {
  return `urn:adsk.objects:os.object:${bucketKey}/${objectKey}`;
}

function derivativeUrn(bucketKey: string, objectKey: string) {
  return derivativeUrnFromObjectId(objectUrn(bucketKey, objectKey));
}

function derivativeUrnFromObjectId(objectId: string) {
  const bytes = new TextEncoder().encode(objectId);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function submitModelDerivativeUrn(urn: string) {
  const token = await getApsToken(DERIVATIVE_SCOPES);
  await apsFetch<Record<string, unknown>>(
    "/modelderivative/v2/designdata/job",
    token.access_token,
    {
      method: "POST",
      headers: { "x-ads-force": "true" },
      body: JSON.stringify({
        input: { urn },
        output: {
          formats: [
            {
              type: "svf2",
              views: ["2d", "3d"],
              advanced: { generateMasterViews: true },
            },
          ],
        },
      }),
    },
  );
}

async function submitModelDerivativeJob(
  bucketKey: string,
  inputObjectKey: string,
  inputObjectId?: string,
): Promise<WorkItemResponse> {
  const urn = inputObjectId
    ? derivativeUrnFromObjectId(inputObjectId)
    : derivativeUrn(bucketKey, inputObjectKey);
  await submitModelDerivativeUrn(urn);
  return { id: `md:${urn}`, status: "pending" };
}

export async function submitRevitWorkItem(
  inputObjectKey: string,
  outputObjectKey: string,
  jobId: string,
  ruleSet: string,
  revitVersion: string,
  rules: Array<Record<string, unknown>>,
  inputObjectId?: string,
) {
  const { activityId, bucketKey } = await getApsConfig();
  if (!activityId || revitVersion !== "2025") {
    return submitModelDerivativeJob(bucketKey, inputObjectKey, inputObjectId);
  }

  const token = await getApsToken([...STORAGE_SCOPES, "code:all"]);
  const inputUrn = objectUrn(bucketKey, inputObjectKey);
  const outputUrn = objectUrn(bucketKey, outputObjectKey);
  return apsFetch<WorkItemResponse>("/da/us-east/v3/workitems", token.access_token, {
    method: "POST",
    body: JSON.stringify({
      activityId,
      arguments: {
        rvtFile: {
          url: inputUrn,
          verb: "get",
          localName: "input.rvt",
          headers: { Authorization: `Bearer ${token.access_token}` },
        },
        jobParams: {
          url: `data:application/json,${encodeURIComponent(
            JSON.stringify({ jobId, ruleSet, revitVersion, rules }),
          )}`,
          verb: "get",
          localName: "job.json",
        },
        result: {
          url: outputUrn,
          verb: "put",
          localName: "result.json",
          headers: { Authorization: `Bearer ${token.access_token}` },
        },
      },
    }),
  });
}

async function getDerivativeStatus(workItemId: string): Promise<WorkItemResponse> {
  const urn = workItemId.slice(3);
  const token = await getApsToken(["data:read", "viewables:read"]);
  const response = await fetch(
    `${APS_BASE_URL}/modelderivative/v2/designdata/${encodeURIComponent(urn)}/manifest`,
    { headers: { Authorization: `Bearer ${token.access_token}` } },
  );
  if (response.status === 404) return { id: workItemId, status: "pending" };
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`APS ${response.status}: ${detail.slice(0, 400)}`);
  }
  const manifest = (await response.json()) as DerivativeManifestNode;
  const raw = (manifest.status || "pending").toLowerCase();
  const complete = manifest.progress?.toLowerCase() === "complete";
  const status = raw === "success" ? (complete ? "success" : "inprogress") : raw;
  const messages: DerivativeMessage[] = [];
  const collectMessages = (node: DerivativeManifestNode) => {
    messages.push(...(node.messages || []));
    node.derivatives?.forEach(collectMessages);
  };
  collectMessages(manifest);
  const error = messages.find((message) => message.type?.toLowerCase() === "error");
  return {
    id: workItemId,
    status,
    errorCode: error?.code,
    errorMessage: error?.message,
  };
}

export async function retryModelDerivativeWorkItem(workItemId: string) {
  if (!workItemId.startsWith("md:")) {
    throw new Error("Only Model Derivative jobs can be retried here.");
  }
  const urn = workItemId.slice(3);
  await submitModelDerivativeUrn(urn);
  return { id: workItemId, status: "pending" } satisfies WorkItemResponse;
}

export async function getWorkItemStatus(workItemId: string) {
  if (workItemId.startsWith("md:")) return getDerivativeStatus(workItemId);
  const token = await getApsToken(["code:all"]);
  return apsFetch<WorkItemResponse>(
    `/da/us-east/v3/workitems/${encodeURIComponent(workItemId)}`,
    token.access_token,
  );
}

function normalizedViewText(value?: string) {
  return (value || "").trim().toLowerCase();
}

function isMasterPropertyView(view: DerivativeView) {
  const name = normalizedViewText(view.name);
  const phases = normalizedViewText(view.phaseNames);
  return Boolean(name && phases && name === phases);
}

function isPreferredPropertyView(view: DerivativeView) {
  const role = normalizedViewText(view.role);
  const type = normalizedViewText(view.type);
  const name = normalizedViewText(view.name);
  return (
    role === "3d" ||
    type === "3d" ||
    name.includes("3d") ||
    (type === "geometry" && role !== "2d")
  );
}

function propertyViewPriority(view: DerivativeView) {
  const role = normalizedViewText(view.role);
  const type = normalizedViewText(view.type);
  const name = normalizedViewText(view.name);
  let score = 0;
  if (isMasterPropertyView(view)) score += 2_000;
  if (role === "3d") score += 1_000;
  if (type === "3d") score += 900;
  if (type === "geometry") score += 600;
  if (name.includes("master")) score += 500;
  if (name.includes("3d")) score += 350;
  if (name.includes("model")) score += 150;
  if (role === "2d") score -= 1_000;
  if (type === "sheet" || name.includes("sheet")) score -= 400;
  return score;
}

function resultPriority(
  result: ReturnType<typeof buildModelDerivativeResult>,
  sourceElementCount: number,
) {
  return (
    result.summary.matchedElementCount * 1_000_000_000 +
    result.summary.elementCount * 1_000_000 +
    sourceElementCount
  );
}

export async function getModelDerivativeResult(
  workItemId: string,
  rules: ApsExtractionRule[],
) {
  if (!workItemId.startsWith("md:")) {
    throw new Error("This job is not a Model Derivative job.");
  }
  const urn = workItemId.slice(3);
  const token = await getApsToken(["data:read", "viewables:read"]);
  const metadata = await apsFetch<{
    data?: { metadata?: DerivativeView[] };
  }>(
    `/modelderivative/v2/designdata/${encodeURIComponent(urn)}/metadata`,
    token.access_token,
    { headers: { "x-ads-force": "true" } },
  );
  const views = metadata.data?.metadata || [];
  if (!views.length) throw new Error("APS did not return a model view for this RVT file.");

  const orderedViews = views
    .map((view, index) => ({ view, index }))
    .sort(
      (a, b) =>
        propertyViewPriority(b.view) - propertyViewPriority(a.view) || a.index - b.index,
    )
    .map(({ view }) => view);
  const preferredViews = orderedViews
    .filter(isPreferredPropertyView)
    .slice(0, MAX_PREFERRED_PROPERTY_VIEWS);
  const fallbackViews = orderedViews
    .filter((view) => !isPreferredPropertyView(view))
    .slice(0, MAX_FALLBACK_PROPERTY_VIEWS);
  const candidates = preferredViews.length ? preferredViews : fallbackViews;

  let best:
    | {
        result: ReturnType<typeof buildModelDerivativeResult>;
        sourceElementCount: number;
        priority: number;
      }
    | undefined;
  let lastError: unknown;
  let propertiesPending = false;

  for (const view of candidates) {
    try {
      const response = await fetch(
        `${APS_BASE_URL}/modelderivative/v2/designdata/${encodeURIComponent(
          urn,
        )}/metadata/${encodeURIComponent(view.guid)}/properties?forceget=true`,
        { headers: { Authorization: `Bearer ${token.access_token}` } },
      );
      if (response.status === 202) {
        propertiesPending = true;
        continue;
      }
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`APS ${response.status}: ${detail.slice(0, 400)}`);
      }
      const properties = (await response.json()) as {
        data?: { collection?: ModelDerivativeProperty[] };
      };
      const collection = properties.data?.collection;
      if (!Array.isArray(collection)) {
        propertiesPending = true;
        continue;
      }

      const objectTreeResponse = await fetch(
        `${APS_BASE_URL}/modelderivative/v2/designdata/${encodeURIComponent(
          urn,
        )}/metadata/${encodeURIComponent(view.guid)}?forceget=true`,
        { headers: { Authorization: `Bearer ${token.access_token}` } },
      );
      if (objectTreeResponse.status === 202) {
        propertiesPending = true;
        continue;
      }
      if (!objectTreeResponse.ok) {
        const detail = await objectTreeResponse.text();
        throw new Error(`APS ${objectTreeResponse.status}: ${detail.slice(0, 400)}`);
      }
      const objectTree = (await objectTreeResponse.json()) as {
        data?: { objects?: ModelDerivativeObjectTreeNode[] };
      };
      const treeObjects = objectTree.data?.objects;
      if (!Array.isArray(treeObjects)) {
        propertiesPending = true;
        continue;
      }
      const enrichedCollection = enrichPropertiesWithObjectTree(
        collection,
        treeObjects,
        rules,
      );
      const result = buildModelDerivativeResult(enrichedCollection, rules, {
        sourceModel: view.name || "RVT model",
      });
      const priority = resultPriority(result, collection.length);
      if (!best || priority > best.priority) {
        best = { result, sourceElementCount: collection.length, priority };
      }
      if (
        isPreferredPropertyView(view) &&
        result.summary.matchedElementCount > 0
      ) {
        break;
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (!best?.sourceElementCount) {
    if (propertiesPending) throw new ApsPropertiesPendingError();
    if (lastError instanceof Error) throw lastError;
    throw new Error(
      "APS đã dịch RVT nhưng Master View 3D không chứa dữ liệu properties của cấu kiện.",
    );
  }

  return {
    ...best.result,
    summary: {
      ...best.result.summary,
      sourceElementCount: best.sourceElementCount,
    },
  };
}

async function getOssDownloadUrl(objectKey: string, token: string) {
  const { bucketKey } = await getApsConfig();
  const result = await apsFetch<{ url: string }>(
    `/oss/v2/buckets/${encodeURIComponent(bucketKey)}/objects/${encodeURIComponent(
      objectKey,
    )}/signeds3download?minutesExpiration=10`,
    token,
  );
  return result.url;
}

export async function getResultDownloadUrl(outputObjectKey: string) {
  const token = await getApsToken(["data:read"]);
  return getOssDownloadUrl(outputObjectKey, token.access_token);
}

export async function getApsMode() {
  const runtime = await getRuntimeEnv();
  return runtime.APS_ACTIVITY_ID ? "design-automation" : "model-derivative";
}

export async function isApsConfigured() {
  const runtime = await getRuntimeEnv();
  return Boolean(
    runtime.APS_CLIENT_ID && runtime.APS_CLIENT_SECRET && runtime.APS_BUCKET_KEY,
  );
}
