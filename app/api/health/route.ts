import { getApsMode, isApsConfigured } from "../../../lib/aps";
import { isAutodeskOAuthConfigured } from "../../../lib/autodesk-oauth";
import { JOB_API_CONTRACT_VERSION } from "../../../lib/job-contract";
import {
  accessDeniedResponse,
  getAuthenticatedUserEmail,
  getRuntimeEnv,
} from "../../../lib/runtime";

export async function GET(request: Request) {
  try {
    getAuthenticatedUserEmail(request);
    const runtime = await getRuntimeEnv();
    const apsConfigured = await isApsConfigured();
    const formaConfigured = await isAutodeskOAuthConfigured();
    return Response.json(
      {
        status: "ok",
        service: "bim-boq-qs",
        clientContractVersion: JOB_API_CONTRACT_VERSION,
        revitEngine: apsConfigured ? "Autodesk APS RVT" : null,
        apsMode: apsConfigured ? await getApsMode() : null,
        apsConfigured,
        formaConfigured,
        preferredEngine: formaConfigured ? "Autodesk Forma AEC Data Model" : null,
        storageConfigured: Boolean(runtime.BUCKET),
        databaseConfigured: Boolean(runtime.DB),
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    return (
      accessDeniedResponse(error) ||
      Response.json(
        { error: { code: "HEALTH_CHECK_FAILED", message: "Không thể kiểm tra dịch vụ." } },
        { status: 500 },
      )
    );
  }
}
