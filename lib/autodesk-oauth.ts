import { and, eq } from "drizzle-orm";
import { getDb } from "../db";
import { autodeskSessions } from "../db/schema";
import {
  getAuthenticatedUserEmail,
  getRuntimeEnv,
  type BimRuntimeEnv,
} from "./runtime";
import { hasDedicatedAutodeskOAuthConfig } from "./autodesk-oauth-config";

const APS_AUTH_BASE_URL = "https://developer.api.autodesk.com/authentication/v2";
const AUTODESK_SESSION_COOKIE = "bim_boq_autodesk_session";
const AUTODESK_STATE_COOKIE = "bim_boq_autodesk_state";
const AUTODESK_SCOPES = ["data:read", "data:write", "data:create"];
const SESSION_MAX_AGE_SECONDS = 14 * 24 * 60 * 60;
const STATE_MAX_AGE_SECONDS = 10 * 60;
const TOKEN_REFRESH_WINDOW_MS = 2 * 60 * 1000;

type AutodeskToken = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type?: string;
  scope?: string;
  expiresAt: number;
};

type OAuthState = {
  state: string;
  ownerEmail: string;
  returnTo: string;
  expiresAt: number;
};

export class AutodeskAuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 401, code = "AUTODESK_AUTH_REQUIRED") {
    super(message);
    this.name = "AutodeskAuthError";
    this.status = status;
    this.code = code;
  }
}

function base64UrlEncode(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary)
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function readCookie(request: Request, name: string) {
  const source = request.headers.get("cookie") || "";
  for (const item of source.split(";")) {
    const separator = item.indexOf("=");
    if (separator < 0) continue;
    if (item.slice(0, separator).trim() !== name) continue;
    return decodeURIComponent(item.slice(separator + 1).trim());
  }
  return null;
}

function cookieHeader(
  name: string,
  value: string,
  maxAge: number,
  options: { httpOnly?: boolean } = {},
) {
  return [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "SameSite=Lax",
    "Secure",
    options.httpOnly === false ? null : "HttpOnly",
  ]
    .filter(Boolean)
    .join("; ");
}

function safeReturnPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

async function getOAuthConfig(request?: Request) {
  const runtime = await getRuntimeEnv();
  const clientId = runtime.AUTODESK_OAUTH_CLIENT_ID?.trim();
  const clientSecret = runtime.AUTODESK_OAUTH_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new AutodeskAuthError(
      "Chưa cấu hình Autodesk Traditional Web App cho kết nối người dùng.",
      503,
      "AUTODESK_OAUTH_NOT_CONFIGURED",
    );
  }
  const callbackUrl =
    runtime.AUTODESK_CALLBACK_URL?.trim() ||
    (request ? `${new URL(request.url).origin}/api/autodesk/callback` : "");
  if (!callbackUrl) {
    throw new AutodeskAuthError(
      "AUTODESK_CALLBACK_URL chưa được cấu hình.",
      503,
      "AUTODESK_CALLBACK_NOT_CONFIGURED",
    );
  }
  return { runtime, clientId, clientSecret, callbackUrl };
}

async function encryptionKey(runtime?: BimRuntimeEnv) {
  const resolvedRuntime = runtime || (await getRuntimeEnv());
  const secret =
    resolvedRuntime.AUTODESK_SESSION_SECRET?.trim() ||
    resolvedRuntime.AUTODESK_OAUTH_CLIENT_SECRET?.trim() ||
    resolvedRuntime.APS_CLIENT_SECRET?.trim();
  if (!secret) {
    throw new AutodeskAuthError(
      "Thiếu khóa mã hóa phiên Autodesk.",
      503,
      "AUTODESK_SESSION_SECRET_MISSING",
    );
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(secret),
  );
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

async function encryptJson(value: unknown, runtime?: BimRuntimeEnv) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await encryptionKey(runtime),
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return `${base64UrlEncode(iv)}.${base64UrlEncode(new Uint8Array(encrypted))}`;
}

async function decryptJson<T>(value: string, runtime?: BimRuntimeEnv) {
  const [ivValue, encryptedValue] = value.split(".");
  if (!ivValue || !encryptedValue) throw new Error("Invalid encrypted value.");
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64UrlDecode(ivValue) },
    await encryptionKey(runtime),
    base64UrlDecode(encryptedValue),
  );
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}

function tokenBasicAuthorization(clientId: string, clientSecret: string) {
  return `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
}

async function requestToken(
  fields: Record<string, string>,
  config: Awaited<ReturnType<typeof getOAuthConfig>>,
) {
  const response = await fetch(`${APS_AUTH_BASE_URL}/token`, {
    method: "POST",
    headers: {
      Authorization: tokenBasicAuthorization(config.clientId, config.clientSecret),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(fields),
  });
  const payload = (await response.json().catch(() => null)) as
    | (Omit<AutodeskToken, "expiresAt"> & {
        error?: string;
        error_description?: string;
      })
    | null;
  if (!response.ok || !payload?.access_token) {
    const detail = payload?.error_description || payload?.error || response.statusText;
    throw new AutodeskAuthError(
      `Autodesk OAuth không cấp được token: ${detail}`,
      502,
      "AUTODESK_TOKEN_FAILED",
    );
  }
  return {
    ...payload,
    expiresAt: Date.now() + Math.max(60, Number(payload.expires_in || 3600)) * 1000,
  } satisfies AutodeskToken;
}

export async function isAutodeskOAuthConfigured() {
  const runtime = await getRuntimeEnv();
  return hasDedicatedAutodeskOAuthConfig(runtime);
}

export async function createAutodeskLoginResponse(request: Request) {
  const ownerEmail = getAuthenticatedUserEmail(request);
  const config = await getOAuthConfig(request);
  const url = new URL(request.url);
  const state: OAuthState = {
    state: crypto.randomUUID(),
    ownerEmail,
    returnTo: safeReturnPath(url.searchParams.get("returnTo")),
    expiresAt: Date.now() + STATE_MAX_AGE_SECONDS * 1000,
  };
  const encryptedState = await encryptJson(state, config.runtime);
  const authorizeUrl = new URL(`${APS_AUTH_BASE_URL}/authorize`);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("client_id", config.clientId);
  authorizeUrl.searchParams.set("redirect_uri", config.callbackUrl);
  authorizeUrl.searchParams.set("scope", AUTODESK_SCOPES.join(" "));
  authorizeUrl.searchParams.set("state", state.state);
  return new Response(null, {
    status: 302,
    headers: {
      Location: authorizeUrl.toString(),
      "Set-Cookie": cookieHeader(
        AUTODESK_STATE_COOKIE,
        encryptedState,
        STATE_MAX_AGE_SECONDS,
      ),
      "Cache-Control": "private, no-store",
    },
  });
}

export async function completeAutodeskCallback(request: Request) {
  const config = await getOAuthConfig(request);
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  if (error) {
    throw new AutodeskAuthError(
      `Autodesk từ chối kết nối: ${url.searchParams.get("error_description") || error}`,
      400,
      "AUTODESK_CONSENT_DENIED",
    );
  }
  const stateCookie = readCookie(request, AUTODESK_STATE_COOKIE);
  if (!code || !returnedState || !stateCookie) {
    throw new AutodeskAuthError(
      "Phiên xác minh Autodesk không đầy đủ. Vui lòng kết nối lại.",
      400,
      "AUTODESK_STATE_MISSING",
    );
  }
  let state: OAuthState;
  try {
    state = await decryptJson<OAuthState>(stateCookie, config.runtime);
  } catch {
    throw new AutodeskAuthError(
      "Phiên xác minh Autodesk không hợp lệ. Vui lòng kết nối lại.",
      400,
      "AUTODESK_STATE_INVALID",
    );
  }
  if (state.state !== returnedState || state.expiresAt < Date.now()) {
    throw new AutodeskAuthError(
      "Phiên xác minh Autodesk đã hết hạn. Vui lòng kết nối lại.",
      400,
      "AUTODESK_STATE_EXPIRED",
    );
  }
  const token = await requestToken(
    {
      grant_type: "authorization_code",
      code,
      redirect_uri: config.callbackUrl,
    },
    config,
  );
  const sessionId = crypto.randomUUID();
  const db = await getDb();
  await db.insert(autodeskSessions).values({
    id: sessionId,
    ownerEmail: state.ownerEmail,
    tokenCipher: await encryptJson(token, config.runtime),
    expiresAt: token.expiresAt,
    scope: token.scope || AUTODESK_SCOPES.join(" "),
  });
  const headers = new Headers({
    Location: state.returnTo,
    "Cache-Control": "private, no-store",
  });
  headers.append(
    "Set-Cookie",
    cookieHeader(
      AUTODESK_SESSION_COOKIE,
      sessionId,
      SESSION_MAX_AGE_SECONDS,
    ),
  );
  headers.append(
    "Set-Cookie",
    cookieHeader(AUTODESK_STATE_COOKIE, "", 0),
  );
  return new Response(null, { status: 302, headers });
}

async function readSession(request: Request) {
  const ownerEmail = getAuthenticatedUserEmail(request);
  const sessionId = readCookie(request, AUTODESK_SESSION_COOKIE);
  if (!sessionId) {
    throw new AutodeskAuthError(
      "Chưa kết nối tài khoản Autodesk.",
      401,
      "AUTODESK_AUTH_REQUIRED",
    );
  }
  const db = await getDb();
  const [session] = await db
    .select()
    .from(autodeskSessions)
    .where(
      and(
        eq(autodeskSessions.id, sessionId),
        eq(autodeskSessions.ownerEmail, ownerEmail),
      ),
    )
    .limit(1);
  if (!session) {
    throw new AutodeskAuthError(
      "Phiên Autodesk không còn hiệu lực. Vui lòng kết nối lại.",
      401,
      "AUTODESK_SESSION_EXPIRED",
    );
  }
  return { db, ownerEmail, sessionId, session };
}

export async function getAutodeskAccessToken(request: Request) {
  const context = await readSession(request);
  const config = await getOAuthConfig(request);
  let token: AutodeskToken;
  try {
    token = await decryptJson<AutodeskToken>(
      context.session.tokenCipher,
      config.runtime,
    );
  } catch {
    throw new AutodeskAuthError(
      "Không thể đọc phiên Autodesk. Vui lòng kết nối lại.",
      401,
      "AUTODESK_SESSION_INVALID",
    );
  }
  if (token.expiresAt - Date.now() <= TOKEN_REFRESH_WINDOW_MS) {
    if (!token.refresh_token) {
      throw new AutodeskAuthError(
        "Phiên Autodesk đã hết hạn. Vui lòng kết nối lại.",
        401,
        "AUTODESK_SESSION_EXPIRED",
      );
    }
    const refreshed = await requestToken(
      {
        grant_type: "refresh_token",
        refresh_token: token.refresh_token,
        scope: AUTODESK_SCOPES.join(" "),
      },
      config,
    );
    token = {
      ...refreshed,
      refresh_token: refreshed.refresh_token || token.refresh_token,
    };
    await context.db
      .update(autodeskSessions)
      .set({
        tokenCipher: await encryptJson(token, config.runtime),
        expiresAt: token.expiresAt,
        scope: token.scope || context.session.scope,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(autodeskSessions.id, context.sessionId));
  }
  return {
    accessToken: token.access_token,
    ownerEmail: context.ownerEmail,
    expiresAt: token.expiresAt,
    scope: context.session.scope || token.scope || "",
  };
}

export async function getAutodeskConnectionStatus(request: Request) {
  try {
    const token = await getAutodeskAccessToken(request);
    return {
      connected: true,
      ownerEmail: token.ownerEmail,
      expiresAt: token.expiresAt,
      scope: token.scope,
    };
  } catch (error) {
    if (error instanceof AutodeskAuthError && error.status === 401) {
      return { connected: false };
    }
    throw error;
  }
}

export async function logoutAutodesk(request: Request) {
  const sessionId = readCookie(request, AUTODESK_SESSION_COOKIE);
  if (sessionId) {
    const db = await getDb();
    await db
      .delete(autodeskSessions)
      .where(eq(autodeskSessions.id, sessionId))
      .catch(() => undefined);
  }
  return new Response(null, {
    status: 204,
    headers: {
      "Set-Cookie": cookieHeader(AUTODESK_SESSION_COOKIE, "", 0),
      "Cache-Control": "private, no-store",
    },
  });
}

export function autodeskAuthErrorResponse(error: unknown) {
  if (!(error instanceof AutodeskAuthError)) return null;
  return Response.json(
    { error: { code: error.code, message: error.message } },
    { status: error.status },
  );
}
