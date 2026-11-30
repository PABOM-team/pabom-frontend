"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect } from "react";
import { configureAnalytics, trackScreen } from "@pabom/core/analytics/analytics";
import { appEnvOf } from "@pabom/core/analytics/values";
import { env } from "@pabom/core/config/env";
import {
  browserGtag,
  cleanReferrer,
  createGtagTransport,
  expiredGaCookies,
  RESET_KEY,
} from "@/shared/lib/gtag";

/** 사생활 보호 모드 등에서는 읽기만 해도 예외가 난다 */
function localStorageOrNone() {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/** 탈퇴한 뒤 처음 여는 페이지면 gtag 를 불러오기 전에 GA 쿠키를 지운다 */
function forgetDeviceIfAsked(storage: Storage | undefined) {
  if (!storage?.getItem(RESET_KEY)) return;
  expiredGaCookies(document.cookie, window.location.hostname).forEach((expired) => {
    document.cookie = expired;
  });
  storage.removeItem(RESET_KEY);
}

/** 측정 ID 가 있을 때만 gtag 전송기를 끼운다 */
export function startAnalytics(measurementId: string) {
  if (!measurementId || typeof window === "undefined") return;
  const storage = localStorageOrNone();
  forgetDeviceIfAsked(storage);
  configureAnalytics(
    createGtagTransport({
      measurementId,
      origin: window.location.origin,
      referrer: cleanReferrer(document.referrer, window.location.hostname),
      debug: appEnvOf(env.apiBaseUrl) === "dev",
      gtag: browserGtag,
      storage,
    }),
  );
}

// 자식 화면의 effect(첫 이벤트)보다 먼저 끼워야 해서 모듈을 불러올 때 켠다
startAnalytics(env.gaMeasurementId);

/**
 * GA 스크립트와 화면 조회. 로그인 콜백 주소에는 인가 코드가 있어 그 화면에서는 스크립트를 부르지 않는다.
 * 그동안의 이벤트는 dataLayer 에 쌓였다가 다음 화면에서 나간다
 */
export function Analytics({ measurementId = env.gaMeasurementId }: { measurementId?: string }) {
  const pathname = usePathname();

  useEffect(() => trackScreen(pathname), [pathname]);

  if (!measurementId || pathname.startsWith("/auth/callback/")) return null;
  return (
    <Script
      src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
      strategy="afterInteractive"
    />
  );
}
