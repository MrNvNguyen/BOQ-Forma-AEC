import { categoryLabel } from "./default-qs-rules.ts";
import {
  buildModelDerivativeResult,
  type ApsExtractionRule,
  type ModelDerivativeProperty,
} from "./model-derivative-boq.ts";

const APS_API_BASE_URL = "https://developer.api.autodesk.com";
const AEC_GRAPHQL_URL = `${APS_API_BASE_URL}/aec/graphql`;
// Autodesk validates PaginationInput.limit as strictly below 100 even though
// the public error message describes the accepted range as 0–100.
// Keep one shared safe value so Hub, Project, Model and Element queries cannot
// drift back to the rejected boundary value.
export const AEC_PAGE_LIMIT = 99;
// Element payloads are substantially heavier than Hub/Project/Model lists
// because every row includes instance properties plus Type/Level references.
// MEPF elements typically expose the largest property bags, so keep those
// pages deliberately smaller to avoid Autodesk AEC GraphQL gateway timeouts.
export const AEC_ELEMENT_PAGE_LIMIT = 60;
export const AEC_MEP_ELEMENT_PAGE_LIMIT = 25;
// One AEC page is intentionally processed per status request. MEPF pages carry
// many properties and are evaluated against material/system rules; processing
// several pages in one Worker invocation can exceed the production CPU budget.
export const AEC_QUERIES_PER_TICK = 1;
const DATA_UPLOAD_PART_SIZE = 8 * 1024 * 1024;
const DATA_UPLOAD_URL_BATCH_SIZE = 25;

export const SUPPORTED_AEC_REGIONS = [
  "US",
  "AUS",
  "EMEA",
  "IND",
  "JPN",
  "GBR",
  "DEU",
  "CAN",
] as const;

export type AecRegion = (typeof SUPPORTED_AEC_REGIONS)[number];

type GraphqlError = {
  message?: string;
  extensions?: Record<string, unknown>;
};

type GraphqlPayload<T> = {
  data?: T;
  errors?: GraphqlError[];
  extensions?: {
    pointValue?: {
      requestedQueryPointValue?: number;
      actualQueryPointValue?: number;
    };
  };
};

export class AecDataModelError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfterSeconds: number | null;

  constructor(
    message: string,
    options: { code?: string; status?: number; retryAfterSeconds?: number | null } = {},
  ) {
    super(message);
    this.name = "AecDataModelError";
    this.code = options.code || "AEC_DATA_MODEL_FAILED";
    this.status = options.status || 502;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }
}

const TRANSIENT_AEC_HTTP_STATUSES = new Set([408, 425, 500, 502, 503, 504]);

function responseRetryAfterSeconds(response: Response, fallback: number) {
  const raw = response.headers.get("retry-after")?.trim();
  if (!raw) return fallback;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.max(1, seconds);
  const date = Date.parse(raw);
  if (!Number.isFinite(date)) return fallback;
  return Math.max(1, Math.ceil((date - Date.now()) / 1_000));
}

function isAecRateLimitMessage(message: string) {
  return (
    /(?:^|\D)10058(?:\D|$)/.test(message) ||
    /reduce your rate of simultaneous reads/i.test(message) ||
    /too many requests|rate.?limit/i.test(message)
  );
}

export function isTransientAecDataModelError(error: unknown) {
  const candidate = error as
    | { code?: unknown; status?: unknown; message?: unknown }
    | null
    | undefined;
  const status = Number(candidate?.status);
  const code = String(candidate?.code || "");
  const message =
    typeof candidate?.message === "string"
      ? candidate.message
      : typeof error === "string"
        ? error
        : "";
  return (
    TRANSIENT_AEC_HTTP_STATUSES.has(status) ||
    code === "AEC_UPSTREAM_UNAVAILABLE" ||
    /AEC Data Model HTTP (?:408|425|500|502|503|504)\b/i.test(message) ||
    /AEC Data Model.*(?:tạm thời|phản hồi chậm|gateway|timeout)/i.test(message)
  );
}

export function normalizeAecRegion(value: string | null | undefined): AecRegion {
  const normalized = value?.trim().toUpperCase() || "US";
  return SUPPORTED_AEC_REGIONS.includes(normalized as AecRegion)
    ? (normalized as AecRegion)
    : "US";
}

export function aecPagination(
  cursor: string | null = null,
  requestedLimit = AEC_PAGE_LIMIT,
) {
  const limit = Math.max(
    1,
    Math.min(AEC_PAGE_LIMIT, Math.trunc(requestedLimit || AEC_PAGE_LIMIT)),
  );
  return {
    limit,
    ...(cursor ? { cursor } : {}),
  };
}

export function aecElementPageLimit(discipline: string | null | undefined) {
  return discipline === "MEP"
    ? AEC_MEP_ELEMENT_PAGE_LIMIT
    : AEC_ELEMENT_PAGE_LIMIT;
}

async function aecGraphql<T>(
  accessToken: string,
  region: AecRegion,
  query: string,
  variables: Record<string, unknown> = {},
) {
  const response = await fetch(AEC_GRAPHQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      Region: region,
    },
    body: JSON.stringify({ query, variables }),
  });
  const payload = (await response.json().catch(() => null)) as
    | GraphqlPayload<T>
    | null;
  const graphqlMessage =
    payload?.errors
      ?.map((item) => item.message)
      .filter(Boolean)
      .join("; ") || "";
  if (response.status === 429 || isAecRateLimitMessage(graphqlMessage)) {
    const retryAfter = responseRetryAfterSeconds(response, 8);
    throw new AecDataModelError(
      "AEC Data Model đang giới hạn tốc độ truy vấn. Hệ thống sẽ tự tiếp tục.",
      {
        code: "AEC_RATE_LIMITED",
        status: 429,
        retryAfterSeconds: retryAfter,
      },
    );
  }
  if (TRANSIENT_AEC_HTTP_STATUSES.has(response.status)) {
    throw new AecDataModelError(
      "Autodesk AEC Data Model đang phản hồi chậm. Hệ thống sẽ giữ tiến độ và tự thử lại.",
      {
        code: "AEC_UPSTREAM_UNAVAILABLE",
        status: response.status,
        retryAfterSeconds: responseRetryAfterSeconds(response, 8),
      },
    );
  }
  if (!response.ok || payload?.errors?.length || !payload?.data) {
    const message =
      graphqlMessage || `AEC Data Model HTTP ${response.status}`;
    const friendly = /not enabled|not activated|aec data model.*disabled/i.test(message)
      ? "AEC Data Model chưa được Account Admin kích hoạt cho Forma Hub này."
      : message;
    throw new AecDataModelError(friendly, {
      code: "AEC_GRAPHQL_FAILED",
      status: response.ok ? 422 : response.status,
    });
  }
  return {
    data: payload.data,
    points:
      payload.extensions?.pointValue?.actualQueryPointValue ||
      payload.extensions?.pointValue?.requestedQueryPointValue ||
      0,
  };
}

type AecHubResult = {
  id: string;
  name?: string | null;
  alternativeIdentifiers?: { dataManagementAPIHubId?: string | null } | null;
};

type AecProjectResult = {
  id: string;
  name?: string | null;
  alternativeIdentifiers?: {
    dataManagementAPIProjectId?: string | null;
  } | null;
};

type AecElementGroupResult = {
  id: string;
  name?: string | null;
  alternativeIdentifiers?: {
    fileUrn?: string | null;
    fileVersionUrn?: string | null;
  } | null;
};

async function collectCursorPages<T>(
  loadPage: (cursor: string | null) => Promise<{
    results: T[];
    cursor: string | null;
  }>,
  maxPages = 20,
) {
  const results: T[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page += 1) {
    const next = await loadPage(cursor);
    results.push(...next.results);
    if (!next.cursor || next.cursor === cursor) break;
    cursor = next.cursor;
  }
  return results;
}

export async function listAecHubs(accessToken: string, region: AecRegion) {
  const results = await collectCursorPages<AecHubResult>(async (cursor) => {
    const response = await aecGraphql<{
      hubs: {
        pagination?: { cursor?: string | null };
        results?: AecHubResult[];
      };
    }>(
      accessToken,
      region,
      `query GetHubs($pagination: PaginationInput) {
        hubs(pagination: $pagination) {
          pagination { cursor }
          results {
            id
            name
            alternativeIdentifiers { dataManagementAPIHubId }
          }
        }
      }`,
      { pagination: aecPagination(cursor) },
    );
    return {
      results: response.data.hubs.results || [],
      cursor: response.data.hubs.pagination?.cursor || null,
    };
  });
  return results
    .map((item) => ({
      id: item.id,
      name: item.name || "Forma Hub",
      dataManagementHubId:
        item.alternativeIdentifiers?.dataManagementAPIHubId || null,
      region,
    }))
    .sort((left, right) => left.name.localeCompare(right.name, "vi"));
}

export async function listAecProjects(
  accessToken: string,
  region: AecRegion,
  hubId: string,
) {
  const results = await collectCursorPages<AecProjectResult>(async (cursor) => {
    const response = await aecGraphql<{
      projects: {
        pagination?: { cursor?: string | null };
        results?: AecProjectResult[];
      };
    }>(
      accessToken,
      region,
      `query GetProjects($hubId: ID!, $pagination: PaginationInput) {
        projects(hubId: $hubId, pagination: $pagination) {
          pagination { cursor }
          results {
            id
            name
            alternativeIdentifiers { dataManagementAPIProjectId }
          }
        }
      }`,
      {
        hubId,
        pagination: aecPagination(cursor),
      },
    );
    return {
      results: response.data.projects.results || [],
      cursor: response.data.projects.pagination?.cursor || null,
    };
  });
  return results
    .map((item) => ({
      id: item.id,
      name: item.name || "Forma Project",
      dataManagementProjectId:
        item.alternativeIdentifiers?.dataManagementAPIProjectId || null,
    }))
    .sort((left, right) => left.name.localeCompare(right.name, "vi"));
}

export async function listAecElementGroups(
  accessToken: string,
  region: AecRegion,
  projectId: string,
) {
  const results = await collectCursorPages<AecElementGroupResult>(async (cursor) => {
    const response = await aecGraphql<{
      elementGroupsByProject: {
        pagination?: { cursor?: string | null };
        results?: AecElementGroupResult[];
      };
    }>(
      accessToken,
      region,
      `query GetElementGroupsByProject($projectId: ID!, $pagination: PaginationInput) {
        elementGroupsByProject(projectId: $projectId, pagination: $pagination) {
          pagination { cursor }
          results {
            id
            name
            alternativeIdentifiers { fileUrn fileVersionUrn }
          }
        }
      }`,
      {
        projectId,
        pagination: aecPagination(cursor),
      },
    );
    return {
      results: response.data.elementGroupsByProject.results || [],
      cursor: response.data.elementGroupsByProject.pagination?.cursor || null,
    };
  });
  return results
    .map((item) => ({
      id: item.id,
      name: item.name || "Revit model",
      fileUrn: item.alternativeIdentifiers?.fileUrn || null,
      fileVersionUrn: item.alternativeIdentifiers?.fileVersionUrn || null,
    }))
    .sort((left, right) => left.name.localeCompare(right.name, "vi"));
}

type JsonApiResource = {
  id: string;
  type?: string;
  attributes?: Record<string, unknown>;
};

async function dataManagementFetch<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {},
) {
  const response = await fetch(`${APS_API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.api+json",
      ...(init.body ? { "Content-Type": "application/vnd.api+json" } : {}),
      ...init.headers,
    },
  });
  const payload = (await response.json().catch(() => null)) as
    | (T & { errors?: Array<{ detail?: string; title?: string }> })
    | null;
  if (!response.ok || !payload) {
    const detail = payload?.errors
      ?.map((item) => item.detail || item.title)
      .filter(Boolean)
      .join("; ");
    throw new AecDataModelError(
      detail || `Forma Data Management HTTP ${response.status}`,
      { code: "FORMA_DATA_MANAGEMENT_FAILED", status: response.status },
    );
  }
  return payload;
}

export async function listDataManagementTopFolders(
  accessToken: string,
  hubId: string,
  projectId: string,
) {
  const payload = await dataManagementFetch<{ data?: JsonApiResource[] }>(
    accessToken,
    `/project/v1/hubs/${encodeURIComponent(hubId)}/projects/${encodeURIComponent(
      projectId,
    )}/topFolders`,
  );
  return (payload.data || []).map((folder) => ({
    id: folder.id,
    name:
      String(folder.attributes?.displayName || folder.attributes?.name || "Thư mục") ||
      "Thư mục",
  }));
}

export async function createDataManagementStorage(
  accessToken: string,
  projectId: string,
  folderId: string,
  fileName: string,
) {
  const payload = await dataManagementFetch<{ data: JsonApiResource }>(
    accessToken,
    `/data/v1/projects/${encodeURIComponent(projectId)}/storage`,
    {
      method: "POST",
      body: JSON.stringify({
        jsonapi: { version: "1.0" },
        data: {
          type: "objects",
          attributes: { name: fileName },
          relationships: {
            target: { data: { type: "folders", id: folderId } },
          },
        },
      }),
    },
  );
  return payload.data.id;
}

function storageObjectParts(storageId: string) {
  const prefix = "urn:adsk.objects:os.object:";
  if (!storageId.startsWith(prefix)) {
    throw new AecDataModelError("Forma trả về Storage URN không hợp lệ.", {
      code: "FORMA_STORAGE_URN_INVALID",
      status: 422,
    });
  }
  const value = storageId.slice(prefix.length);
  const separator = value.indexOf("/");
  if (separator <= 0 || separator === value.length - 1) {
    throw new AecDataModelError("Forma trả về Storage URN không đầy đủ.", {
      code: "FORMA_STORAGE_URN_INVALID",
      status: 422,
    });
  }
  return { bucketKey: value.slice(0, separator), objectKey: value.slice(separator + 1) };
}

async function ossFetch<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {},
) {
  const response = await fetch(`${APS_API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new AecDataModelError(
      `Forma upload HTTP ${response.status}: ${detail.slice(0, 300)}`,
      { code: "FORMA_UPLOAD_FAILED", status: response.status },
    );
  }
  return (await response.json()) as T;
}

export async function createDataManagementUploadSession(
  accessToken: string,
  storageId: string,
  fileSize: number,
) {
  const totalParts = Math.max(1, Math.ceil(fileSize / DATA_UPLOAD_PART_SIZE));
  return getDataManagementUploadUrls(
    accessToken,
    storageId,
    null,
    1,
    totalParts,
  ).then((upload) => ({
    ...upload,
    partSize: DATA_UPLOAD_PART_SIZE,
    totalParts,
  }));
}

export async function getDataManagementUploadUrls(
  accessToken: string,
  storageId: string,
  uploadKey: string | null,
  firstPart: number,
  totalParts: number,
) {
  const { bucketKey, objectKey } = storageObjectParts(storageId);
  const parts = Math.min(
    DATA_UPLOAD_URL_BATCH_SIZE,
    totalParts - firstPart + 1,
  );
  const params = new URLSearchParams({
    parts: String(parts),
    firstPart: String(firstPart),
    minutesExpiration: "10",
  });
  if (uploadKey) params.set("uploadKey", uploadKey);
  const response = await ossFetch<{ uploadKey: string; urls: string[] }>(
    accessToken,
    `/oss/v2/buckets/${encodeURIComponent(bucketKey)}/objects/${encodeURIComponent(
      objectKey,
    )}/signeds3upload?${params.toString()}`,
  );
  return {
    uploadKey: response.uploadKey,
    urls: response.urls,
    firstPart,
    nextPart: firstPart + parts <= totalParts ? firstPart + parts : null,
  };
}

export async function completeDataManagementUpload(
  accessToken: string,
  storageId: string,
  uploadKey: string,
) {
  const { bucketKey, objectKey } = storageObjectParts(storageId);
  return ossFetch<Record<string, unknown>>(
    accessToken,
    `/oss/v2/buckets/${encodeURIComponent(bucketKey)}/objects/${encodeURIComponent(
      objectKey,
    )}/signeds3upload`,
    {
      method: "POST",
      headers: { "x-ads-meta-Content-Type": "application/octet-stream" },
      body: JSON.stringify({ uploadKey }),
    },
  );
}

export async function createDataManagementItem(
  accessToken: string,
  projectId: string,
  folderId: string,
  storageId: string,
  fileName: string,
) {
  const payload = await dataManagementFetch<{
    data: JsonApiResource;
    included?: JsonApiResource[];
  }>(
    accessToken,
    `/data/v1/projects/${encodeURIComponent(projectId)}/items`,
    {
      method: "POST",
      body: JSON.stringify({
        jsonapi: { version: "1.0" },
        data: {
          type: "items",
          attributes: {
            displayName: fileName,
            extension: {
              type: "items:autodesk.bim360:File",
              version: "1.0",
            },
          },
          relationships: {
            tip: { data: { type: "versions", id: "1" } },
            parent: { data: { type: "folders", id: folderId } },
          },
        },
        included: [
          {
            type: "versions",
            id: "1",
            attributes: {
              name: fileName,
              extension: {
                type: "versions:autodesk.bim360:File",
                version: "1.0",
              },
            },
            relationships: {
              storage: { data: { type: "objects", id: storageId } },
            },
          },
        ],
      }),
    },
  );
  return {
    itemId: payload.data.id,
    fileUrn: payload.data.id,
    versionId: payload.included?.find((item) => item.type === "versions")?.id || null,
  };
}

export async function getElementGroupExtractionStatusAtTip(
  accessToken: string,
  region: AecRegion,
  fileUrn: string,
  dataManagementProjectId: string,
) {
  const response = await aecGraphql<{
    elementGroupExtractionStatusAtTip: {
      status: "IN_PROGRESS" | "FAILED" | "SUCCESS";
      details?: string | null;
      elementGroup?: AecElementGroupResult | null;
    };
  }>(
    accessToken,
    region,
    `query ExtractionStatusAtTip($fileUrn: ID!, $accProjectId: ID!) {
      elementGroupExtractionStatusAtTip(
        fileUrn: $fileUrn,
        accProjectId: $accProjectId
      ) {
        status
        details
        elementGroup {
          id
          name
          alternativeIdentifiers { fileUrn fileVersionUrn }
        }
      }
    }`,
    { fileUrn, accProjectId: dataManagementProjectId },
  );
  return response.data.elementGroupExtractionStatusAtTip;
}

type AecProperty = {
  name?: string | null;
  value?: unknown;
  displayValue?: unknown;
  definition?: { units?: { name?: string | null } | null } | null;
};

type AecReference = {
  name?: string | null;
  value?: {
    id?: string | null;
    name?: string | null;
    properties?: { results?: AecProperty[] | null } | null;
  } | null;
};

type AecElement = {
  id: string;
  name?: string | null;
  alternativeIdentifiers?: { externalElementId?: string | null } | null;
  properties?: { results?: AecProperty[] | null } | null;
  references?: { results?: AecReference[] | null } | null;
};

function propertyDisplayValue(property: AecProperty) {
  if (property.displayValue !== null && property.displayValue !== undefined) {
    return property.displayValue;
  }
  if (property.value === null || property.value === undefined) return "";
  const unit = property.definition?.units?.name?.trim();
  return unit ? `${String(property.value)} ${unit}` : property.value;
}

function propertiesToRecord(properties: AecProperty[] | null | undefined) {
  const record: Record<string, unknown> = {};
  for (const property of properties || []) {
    const name = property.name?.trim();
    if (!name) continue;
    let key = name;
    let suffix = 2;
    while (Object.hasOwn(record, key)) {
      key = `${name} #${suffix}`;
      suffix += 1;
    }
    record[key] = propertyDisplayValue(property);
  }
  return record;
}

function referenceElementName(reference: AecReference) {
  if (reference.value?.name?.trim()) return reference.value.name.trim();
  const preferredNames = new Set(
    ["Element Name", "Name", "Level Name", "Type Name", "Family Name"].map(
      normalizeName,
    ),
  );
  const properties = reference.value?.properties?.results || [];
  const preferred = properties.find((property) =>
    preferredNames.has(normalizeName(property.name)),
  );
  const preferredValue = preferred ? String(propertyDisplayValue(preferred)).trim() : "";
  if (preferredValue) return preferredValue;
  const fallback = properties.find((property) => {
    const value = String(propertyDisplayValue(property)).trim();
    return value && !/^[-+]?\d+(?:[.,]\d+)?(?:\s*[a-z²³]+)?$/i.test(value);
  });
  return fallback ? String(propertyDisplayValue(fallback)).trim() : "";
}

function normalizeName(value: string | null | undefined) {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function stableObjectId(value: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) || 1;
}

export function aecElementToModelDerivativeProperty(
  element: AecElement,
  category: string,
): ModelDerivativeProperty {
  const revitElementId = element.alternativeIdentifiers?.externalElementId?.trim();
  const direct: Record<string, unknown> = {
    Category: category,
    "Element Context": "Instance",
    "AEC Element ID": element.id,
    ...(revitElementId ? { "Revit Element ID": revitElementId } : {}),
  };
  const references: Record<string, unknown> = {};
  for (const reference of element.references?.results || []) {
    const referenceName = reference.name?.trim() || "Reference";
    const referenceValue = referenceElementName(reference);
    references[referenceName] = {
      Name: referenceValue,
      "Element Name": reference.value?.name || "",
      Properties: propertiesToRecord(reference.value?.properties?.results),
    };
    const normalized = normalizeName(referenceName);
    if (normalized.includes("level") || normalized.includes("story")) {
      direct.Level = referenceValue;
      direct["Reference Level"] = referenceValue;
    }
    if (normalized.includes("type")) {
      direct.Type = referenceValue;
      direct["Type Name"] = referenceValue;
    }
    if (normalized.includes("family")) {
      direct.Family = referenceValue;
      direct["Family Name"] = referenceValue;
    }
  }
  return {
    objectid: stableObjectId(element.id),
    externalId: element.id,
    name: element.name || undefined,
    properties: {
      "AEC Data Model": propertiesToRecord(element.properties?.results),
      "AEC References": references,
      "AEC Direct": direct,
    },
  };
}

function rsqlValue(value: string) {
  return /^[A-Za-z0-9_-]+$/.test(value)
    ? value
    : `'${value.replace(/'/g, "\\'")}'`;
}

export function aecCategoryFilter(category: string) {
  return `property.name.category==${rsqlValue(
    category,
  )} and 'property.name.Element Context'==Instance`;
}

export function aecRuleCategories(rules: ApsExtractionRule[]) {
  return [...new Set(
    rules
      .filter((rule) => rule.enabled !== false)
      .map((rule) => categoryLabel(rule.category).trim())
      .filter(Boolean),
  )].sort((left, right) => left.localeCompare(right, "en"));
}

export function aecRulesForCategory(
  rules: ApsExtractionRule[],
  category: string,
) {
  const normalizedCategory = category.trim().toLocaleLowerCase("en");
  return rules.filter(
    (rule) =>
      rule.enabled !== false &&
      categoryLabel(rule.category).trim().toLocaleLowerCase("en") ===
        normalizedCategory,
  );
}

export async function getAecElementPage(
  accessToken: string,
  region: AecRegion,
  elementGroupId: string,
  category: string,
  cursor: string | null,
  pageLimit = AEC_ELEMENT_PAGE_LIMIT,
) {
  const response = await aecGraphql<{
    elementsByElementGroup: {
      pagination?: { pageSize?: number; cursor?: string | null };
      results?: AecElement[];
    };
  }>(
    accessToken,
    region,
    `query GetQsElements(
      $elementGroupId: ID!,
      $elementsFilter: String!,
      $pagination: PaginationInput
    ) {
      elementsByElementGroup(
        elementGroupId: $elementGroupId,
        filter: { query: $elementsFilter },
        pagination: $pagination
      ) {
        pagination { pageSize cursor }
        results {
          id
          name
          alternativeIdentifiers { externalElementId }
          properties {
            results {
              name
              value
              displayValue
              definition { units { name } }
            }
          }
          references {
            results {
              name
              value {
                id
                name
                properties {
                  results {
                    name
                    value
                    displayValue
                    definition { units { name } }
                  }
                }
              }
            }
          }
        }
      }
    }`,
    {
      elementGroupId,
      elementsFilter: aecCategoryFilter(category),
      pagination: aecPagination(cursor, pageLimit),
    },
  );
  const page = response.data.elementsByElementGroup;
  return {
    elements: (page.results || []).map((element) =>
      aecElementToModelDerivativeProperty(element, category),
    ),
    cursor: page.pagination?.cursor || null,
    pageSize: page.pagination?.pageSize || page.results?.length || 0,
    points: response.points,
  };
}

type AecBoqResult = ReturnType<typeof buildModelDerivativeResult> & {
  engine: string;
  revitVersion: string;
  summary: ReturnType<typeof buildModelDerivativeResult>["summary"] & {
    sourceElementCount: number;
    aecPointValue: number;
  };
};

function rowKey(row: AecBoqResult["boqRows"][number]) {
  return [
    row.workCode,
    row.normCode || "",
    row.systemCode || "",
    row.sourceSystem || "",
    row.scheduleType || "",
    row.material || "",
    row.level,
    row.zone,
    row.elementType,
    row.dimensions,
    row.description,
    row.unit,
  ].join("|");
}

function roundQuantity(value: number) {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

export function buildAecPageResult(
  collection: ModelDerivativeProperty[],
  rules: ApsExtractionRule[],
  sourceModel: string,
  revitVersion: string,
  pointValue = 0,
  category?: string,
): AecBoqResult {
  // getAecElementPage already returns a single Category. Restricting the rule
  // set here avoids evaluating every MEPF element against hundreds of rules
  // belonging to unrelated Categories.
  const scopedRules = category ? aecRulesForCategory(rules, category) : rules;
  const result = buildModelDerivativeResult(collection, scopedRules, {
    sourceModel,
  });
  return {
    ...result,
    engine: "Autodesk Forma AEC Data Model",
    revitVersion,
    summary: {
      ...result.summary,
      sourceElementCount: collection.length,
      aecPointValue: pointValue,
    },
  };
}

export function mergeAecBoqResults(
  current: AecBoqResult | null,
  next: AecBoqResult,
): AecBoqResult {
  if (!current) return next;
  const rows = new Map(current.boqRows.map((row) => [rowKey(row), { ...row }]));
  for (const row of next.boqRows) {
    const key = rowKey(row);
    const existing = rows.get(key);
    if (!existing) {
      rows.set(key, { ...row });
      continue;
    }
    existing.quantity = roundQuantity(existing.quantity + row.quantity);
    existing.elementCount += row.elementCount;
    existing.elementIds = [
      ...new Set([...(existing.elementIds || []), ...(row.elementIds || [])]),
    ];
    existing.externalIds = [
      ...new Set([...(existing.externalIds || []), ...(row.externalIds || [])]),
    ];
    existing.needsReview = existing.needsReview || row.needsReview;
  }

  const categoryDiagnostics = new Map<string, number>();
  for (const item of [
    ...current.categoryDiagnostics,
    ...next.categoryDiagnostics,
  ]) {
    categoryDiagnostics.set(
      item.category,
      (categoryDiagnostics.get(item.category) || 0) + item.count,
    );
  }

  const quantityDiagnostics = new Map<
    string,
    { affectedElements: number; availableParameters: Set<string> }
  >();
  for (const item of [
    ...current.quantityDiagnostics,
    ...next.quantityDiagnostics,
  ]) {
    const existing = quantityDiagnostics.get(item.parameterName) || {
      affectedElements: 0,
      availableParameters: new Set<string>(),
    };
    existing.affectedElements += item.affectedElements;
    item.availableParameters.forEach((value) =>
      existing.availableParameters.add(value),
    );
    quantityDiagnostics.set(item.parameterName, existing);
  }

  const boqRows = [...rows.values()].sort((left, right) =>
    [left.discipline, left.workCode, left.sourceSystem, left.material, left.scheduleType, left.level, left.elementType]
      .join("|")
      .localeCompare(
        [right.discipline, right.workCode, right.sourceSystem, right.material, right.scheduleType, right.level, right.elementType].join(
          "|",
        ),
        "vi",
      ),
  );
  const elementCount = current.summary.elementCount + next.summary.elementCount;
  const matchedElementCount =
    current.summary.matchedElementCount + next.summary.matchedElementCount;
  const warnings = [...current.warnings, ...next.warnings].slice(0, 200);
  return {
    ...current,
    engine: "Autodesk Forma AEC Data Model",
    summary: {
      elementCount,
      matchedElementCount,
      boqRowCount: boqRows.length,
      warningCount: warnings.length,
      mappingRate: elementCount
        ? roundQuantity((matchedElementCount * 100) / elementCount)
        : 0,
      sourceElementCount:
        current.summary.sourceElementCount + next.summary.sourceElementCount,
      aecPointValue:
        current.summary.aecPointValue + next.summary.aecPointValue,
    },
    boqRows,
    elementTraces: [
      ...current.elementTraces,
      ...next.elementTraces,
    ].slice(0, 500),
    warnings,
    categoryDiagnostics: [...categoryDiagnostics.entries()]
      .sort((left, right) => right[1] - left[1])
      .slice(0, 20)
      .map(([category, count]) => ({ category, count })),
    quantityDiagnostics: [...quantityDiagnostics.entries()].map(
      ([parameterName, diagnostic]) => ({
        parameterName,
        affectedElements: diagnostic.affectedElements,
        availableParameters: [...diagnostic.availableParameters].slice(0, 20),
      }),
    ),
  };
}

export type { AecBoqResult };
