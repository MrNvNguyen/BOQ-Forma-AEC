import {
  autodeskAuthErrorResponse,
  getAutodeskConnectionStatus,
  isAutodeskOAuthConfigured,
} from "../../../../lib/autodesk-oauth";
import { accessDeniedResponse } from "../../../../lib/runtime";

export async function GET(request: Request) {
  try {
    const configured = await isAutodeskOAuthConfigured();
    if (!configured) {
      return Response.json(
        {
          configured: false,
          connected: false,
          setupCode: "TRADITIONAL_WEB_APP_REQUIRED",
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    return Response.json(
      {
        configured,
        ...(await getAutodeskConnectionStatus(request)),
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
            code: "AUTODESK_STATUS_FAILED",
            message: "Không thể kiểm tra kết nối Autodesk.",
          },
        },
        { status: 500 },
      )
    );
  }
}
