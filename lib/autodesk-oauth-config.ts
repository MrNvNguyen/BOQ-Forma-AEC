export type AutodeskOAuthCredentialEnv = {
  AUTODESK_OAUTH_CLIENT_ID?: string;
  AUTODESK_OAUTH_CLIENT_SECRET?: string;
};

export function hasDedicatedAutodeskOAuthConfig(
  runtime: AutodeskOAuthCredentialEnv,
) {
  return Boolean(
    runtime.AUTODESK_OAUTH_CLIENT_ID?.trim() &&
      runtime.AUTODESK_OAUTH_CLIENT_SECRET?.trim(),
  );
}
