import { getRuntimeEnv } from "./runtime.ts";

const RESULT_CONTENT_TYPE = "application/json; charset=utf-8";

type ResultBucket = Pick<R2Bucket, "get" | "put">;

export async function putResultJsonToBucket(
  bucket: ResultBucket,
  objectKey: string,
  resultJson: string,
) {
  await bucket.put(objectKey, resultJson, {
    httpMetadata: {
      contentType: RESULT_CONTENT_TYPE,
      cacheControl: "private, no-store",
    },
    customMetadata: {
      storageKind: "bim-boq-result",
    },
  });
}

export async function storeJobResultJson(
  objectKey: string,
  resultJson: string,
) {
  const runtime = await getRuntimeEnv();
  if (!runtime.BUCKET) {
    throw new Error("Result object storage is unavailable.");
  }
  await putResultJsonToBucket(runtime.BUCKET, objectKey, resultJson);
}

export async function getStoredJobResult(objectKey: string) {
  const runtime = await getRuntimeEnv();
  if (!runtime.BUCKET) return null;
  return runtime.BUCKET.get(objectKey);
}
