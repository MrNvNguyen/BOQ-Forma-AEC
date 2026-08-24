import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import {
  chatGPTSignOutPath,
  getChatGPTUser,
  requireChatGPTUser,
} from "./chatgpt-auth";
import {
  isAllowedOneCadEmail,
  isLocalPreviewHostname,
  ONECAD_ALLOWED_DOMAIN,
  ONECAD_OWNER_ADMIN_EMAIL,
} from "../lib/runtime";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "BIM BOQ QS",
  description:
    "Trích xuất khối lượng từ mô hình Revit 2023–2027 và ánh xạ thành BOQ theo quy tắc QS.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const requestHeaders = await headers();
  const hostname = (requestHeaders.get("host") || "").split(":", 1)[0];
  const isLocalPreview = isLocalPreviewHostname(hostname);
  const signedInUser = await getChatGPTUser();
  const user = signedInUser ||
    (isLocalPreview
      ? {
          displayName: "Local preview",
          email: `local-preview@${ONECAD_ALLOWED_DOMAIN}`,
          fullName: null,
        }
      : await requireChatGPTUser("/"));
  const canUseApplication = isAllowedOneCadEmail(user.email);

  return (
    <html lang="vi">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        {canUseApplication ? (
          children
        ) : (
          <main className="access-page">
            <section className="access-card" aria-labelledby="access-title">
              <span className="access-mark" aria-hidden="true">1C</span>
              <p className="access-kicker">BIM TEAM · ONECAD VIET NAM</p>
              <h1 id="access-title">Tài khoản chưa được cấp quyền</h1>
              <p>
                Ứng dụng chỉ dành cho người dùng đăng nhập bằng email
                <strong> @{ONECAD_ALLOWED_DOMAIN}</strong> và tài khoản quản trị
                của chủ sở hữu.
              </p>
              <div className="access-current-user">
                <span>Tài khoản hiện tại</span>
                <strong>{user.email}</strong>
              </div>
              <a className="access-action" href={chatGPTSignOutPath("/")}>
                Đổi tài khoản đăng nhập
              </a>
              <small>
                Quản trị hệ thống: {ONECAD_OWNER_ADMIN_EMAIL}
              </small>
            </section>
          </main>
        )}
      </body>
    </html>
  );
}
