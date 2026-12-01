import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "teamup | 大学生竞赛双向智能组队平台",
  description: "teamup，大学生竞赛双向智能组队平台。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
