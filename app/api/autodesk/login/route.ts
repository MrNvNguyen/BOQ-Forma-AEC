import {
  autodeskAuthErrorResponse,
  createAutodeskLoginResponse,
} from "../../../../lib/autodesk-oauth";
import { accessDeniedResponse } from "../../../../lib/runtime";

export async function GET(request: Request) {
  try {
    return await createAutodeskLoginResponse(request);
  } catch (error) {
    return (
      accessDeniedResponse(error) ||
      autodeskAuthErrorResponse(error) ||
      Response.json(
        {
          error: {
            code: "AUTODESK_LOGIN_FAILED",
            message: "Không thể bắt đầu kết nối Autodesk.",
          },
        },
        { status: 500 },
      )
    );
  }
}
