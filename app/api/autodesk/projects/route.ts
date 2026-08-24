import {
  autodeskAuthErrorResponse,
  getAutodeskAccessToken,
} from "../../../../lib/autodesk-oauth";
import {
  AecDataModelError,
  listAecProjects,
  normalizeAecRegion,
} from "../../../../lib/forma";
import { accessDeniedResponse } from "../../../../lib/runtime";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const hubId = url.searchParams.get("hubId")?.trim();
    if (!hubId) {
      return Response.json(
        { error: { code: "HUB_REQUIRED", message: "hubId là bắt buộc." } },
        { status: 400 },
      );
    }
    const { accessToken } = await getAutodeskAccessToken(request);
    const region = normalizeAecRegion(url.searchParams.get("region"));
    return Response.json(
      { projects: await listAecProjects(accessToken, region, hubId), region },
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
                : "AEC_PROJECT_LIST_FAILED",
            message:
              error instanceof Error
                ? error.message
                : "Không thể đọc dự án Forma.",
          },
        },
        { status: error instanceof AecDataModelError ? error.status : 500 },
      )
    );
  }
}
