import {
  autodeskAuthErrorResponse,
  getAutodeskAccessToken,
} from "../../../../lib/autodesk-oauth";
import {
  AecDataModelError,
  listAecHubs,
  normalizeAecRegion,
} from "../../../../lib/forma";
import { accessDeniedResponse } from "../../../../lib/runtime";

export async function GET(request: Request) {
  try {
    const { accessToken } = await getAutodeskAccessToken(request);
    const region = normalizeAecRegion(new URL(request.url).searchParams.get("region"));
    return Response.json(
      { hubs: await listAecHubs(accessToken, region), region },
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
                : "AEC_HUB_LIST_FAILED",
            message:
              error instanceof Error
                ? error.message
                : "Không thể đọc Forma Hub.",
          },
        },
        { status: error instanceof AecDataModelError ? error.status : 500 },
      )
    );
  }
}
