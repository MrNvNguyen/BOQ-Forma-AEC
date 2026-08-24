export type BimRuntimeEnv = {
  DB?: D1Database;
  BUCKET?: R2Bucket;
  APS_CLIENT_ID?: string;
  APS_CLIENT_SECRET?: string;
  APS_BUCKET_KEY?: string;
  APS_ACTIVITY_ID?: string;
  AUTODESK_OAUTH_CLIENT_ID?: string;
  AUTODESK_OAUTH_CLIENT_SECRET?: string;
  AUTODESK_CALLBACK_URL?: string;
  AUTODESK_SESSION_SECRET?: string;
};

export const ONECAD_ALLOWED_DOMAIN = "onecadvn.com";
export const ONECAD_OWNER_ADMIN_EMAIL = "eng.vnnguyen@gmail.com";

export class OneCadAccessError extends Error {
  readonly code: "AUTH_REQUIRED" | "DOMAIN_NOT_ALLOWED";
  readonly status: 401 | 403;

  constructor(
    message: string,
    status: 401 | 403,
    code: "AUTH_REQUIRED" | "DOMAIN_NOT_ALLOWED",
  ) {
    super(message);
    this.name = "OneCadAccessError";
    this.status = status;
    this.code = code;
  }
}

export function isAllowedOneCadEmail(value: string | null | undefined) {
  const email = value?.trim().toLowerCase() || "";
  if (email === ONECAD_OWNER_ADMIN_EMAIL) return true;

  const separator = email.lastIndexOf("@");
  return separator > 0 && email.slice(separator + 1) === ONECAD_ALLOWED_DOMAIN;
}

export function isLocalPreviewHostname(value: string) {
  return value === "localhost" || value === "127.0.0.1" || value === "terminal.local";
}

export function accessDeniedResponse(error: unknown) {
  if (!(error instanceof OneCadAccessError)) return null;
  return Response.json(
    { error: { code: error.code, message: error.message } },
    { status: error.status },
  );
}

export async function getRuntimeEnv(): Promise<BimRuntimeEnv> {
  const runtimeModule = await import("cloudflare:workers");
  return runtimeModule.env as unknown as BimRuntimeEnv;
}

export async function requireBinding<K extends keyof BimRuntimeEnv>(key: K) {
  const value = (await getRuntimeEnv())[key];
  if (!value) {
    throw new Error(`Runtime binding ${key} is not configured.`);
  }
  return value as NonNullable<BimRuntimeEnv[K]>;
}

export function getAuthenticatedUserEmail(request: Request) {
  const email = request.headers
    .get("oai-authenticated-user-email")
    ?.trim()
    .toLowerCase();

  if (!email) {
    const hostname = new URL(request.url).hostname;
    if (isLocalPreviewHostname(hostname)) {
      return `local-preview@${ONECAD_ALLOWED_DOMAIN}`;
    }
    throw new OneCadAccessError(
      "Vui lòng đăng nhập bằng tài khoản ChatGPT sử dụng email @onecadvn.com.",
      401,
      "AUTH_REQUIRED",
    );
  }

  if (!isAllowedOneCadEmail(email)) {
    throw new OneCadAccessError(
      "Tài khoản này không thuộc miền @onecadvn.com và chưa được cấp quyền sử dụng.",
      403,
      "DOMAIN_NOT_ALLOWED",
    );
  }

  return email;
}
