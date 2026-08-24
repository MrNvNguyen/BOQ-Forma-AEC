import {
  autodeskAuthErrorResponse,
  logoutAutodesk,
} from "../../../../lib/autodesk-oauth";
import { accessDeniedResponse } from "../../../../lib/runtime";

export async function POST(request: Request) {
  try {
    return await logoutAutodesk(request);
  } catch (error) {
    return (
      accessDeniedResponse(error) ||
      autodeskAuthErrorResponse(error) ||
      Response.json(
        {
          error: {
            code: "AUTODESK_LOGOUT_FAILED",
            message: "Không thể ngắt kết nối Autodesk.",
          },
        },
        { status: 500 },
      )
    );
  }
}
