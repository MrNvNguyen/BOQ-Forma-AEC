import {
  AutodeskAuthError,
  completeAutodeskCallback,
} from "../../../../lib/autodesk-oauth";

export async function GET(request: Request) {
  try {
    return await completeAutodeskCallback(request);
  } catch (error) {
    const message =
      error instanceof AutodeskAuthError
        ? error.message
        : "Không thể hoàn tất kết nối Autodesk.";
    const redirect = new URL("/", request.url);
    redirect.searchParams.set("autodesk", "error");
    redirect.searchParams.set("message", message.slice(0, 240));
    return new Response(null, {
      status: 302,
      headers: {
        Location: redirect.toString(),
        "Cache-Control": "private, no-store",
      },
    });
  }
}
