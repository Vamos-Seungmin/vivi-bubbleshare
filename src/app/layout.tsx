import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "VIVI · OrbitCRM", template: "%s · VIVI" },
  description:
    "OrbitCRM의 AI 검색 가시성과 수집 근거, 마케팅 작업을 확인합니다.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
