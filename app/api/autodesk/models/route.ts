import {
  autodeskAuthErrorResponse,
  getAutodeskAccessToken,
} from "../../../../lib/autodesk-oauth";
import {
  AecDataModelError,
  listAecElementGroups,
  normalizeAecRegion,
} from "../../../../lib/forma";
import { accessDeniedResponse } from "../../../../lib/runtime";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId")?.trim();
    if (!projectId) {
      return Response.json(
        {
          error: {
            code: "PROJECT_REQUIRED",
            message: "projectId là bắt buộc.",
          },
        },
        { status: 400 },
      );
    }
    const { accessToken } = await getAutodeskAccessToken(request);
    const region = normalizeAecRegion(url.searchParams.get("region"));
    return Response.json(
      {
        models: await listAecElementGroups(accessToken, region, projectId),
        region,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return (
      accessDeniedResponse(error) ||
      autodeskAuthErrorResponse(error) ||
      Response.json(
        {
          error: {
            code:
              error instanceof AecDataModelError
                ? error.code
                : "AEC_MODEL_LIST_FAILED",
            message:
              error instanceof Error
                ? error.message
                : "Không thể đọc mô hình AEC Data Model.",
          },
        },
        { status: error instanceof AecDataModelError ? error.status : 500 },
      )
    );
  }
}
