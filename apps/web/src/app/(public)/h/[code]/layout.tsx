import type { Metadata } from "next";
import type { ReactNode } from "react";
import { appEnvOf } from "@pabom/core/analytics/values";
import { env } from "@pabom/core/config/env";

const title = "파봄 돌봄 카드가 도착했어요";
const description = "링크를 열면 개체 정보와 돌봄 기록을 볼 수 있어요";

/**
 * 메신저 미리보기는 모든 카드가 같다. 링크를 긁어 가는 로봇이 개체 이름·사진을 읽지 않게
 * 카드 내용은 넣지 않고, 검색에도 걸리지 않게 한다 (백엔드 인계 카드 정책)
 */
export const metadata: Metadata = {
  metadataBase: new URL(
    appEnvOf(env.apiBaseUrl) === "prod" ? "https://pabom.app" : "https://dev.pabom.app",
  ),
  title: { absolute: title },
  description,
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
  openGraph: {
    type: "website",
    siteName: "파봄",
    locale: "ko_KR",
    title,
    description,
    images: [{ url: "/icons/512", width: 512, height: 512, alt: "파봄" }],
  },
  twitter: { card: "summary", title, description, images: ["/icons/512"] },
};

export default function HandoverLayout({ children }: { children: ReactNode }) {
  return children;
}
