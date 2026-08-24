import {
  autodeskAuthErrorResponse,
  getAutodeskAccessToken,
} from "../../../../lib/autodesk-oauth";
import {
  AecDataModelError,
  listDataManagementTopFolders,
} from "../../../../lib/forma";
import { accessDeniedResponse } from "../../../../lib/runtime";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const hubId = url.searchParams.get("hubId")?.trim();
    const projectId = url.searchParams.get("projectId")?.trim();
    if (!hubId || !projectId) {
      return Response.json(
        {
          error: {
            code: "FORMA_FOLDER_SCOPE_REQUIRED",
            message: "Data Management hubId và projectId là bắt buộc.",
          },
        },
        { status: 400 },
      );
    }
    const { accessToken } = await getAutodeskAccessToken(request);
    return Response.json(
      {
        folders: await listDataManagementTopFolders(
          accessToken,
          hubId,
          projectId,
        ),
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
                : "FORMA_FOLDER_LIST_FAILED",
            message:
              error instanceof Error
                ? error.message
                : "Không thể đọc thư mục Forma.",
          },
        },
        { status: error instanceof AecDataModelError ? error.status : 500 },
      )
    );
  }
}
