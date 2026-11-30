"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useSyncExternalStore } from "react";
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
import { campaignOf } from "@/shared/lib/utm";

/** 사생활 보호 모드 등에서는 읽기만 해도 예외가 난다 */
function usableLocalStorage() {
  try {
    window.localStorage.getItem(RESET_KEY);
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

let started = false;

/**
 * 측정 ID 가 있을 때만 gtag 전송기를 끼운다. 켜지 못하면(광고 차단기가 만든 환경 등) 끈 채로 둔다.
 * 루트 레이아웃이 불러오는 코드라 예외가 나가면 화면 전체가 뜨지 않는다
 */
export function startAnalytics(measurementId: string) {
  started = false;
  if (!measurementId || typeof window === "undefined") return;
  try {
    const storage = usableLocalStorage();
    // 탈퇴한 사람의 쿠키를 지우지 못했으면 같은 기기로 이어지지 않게 켜지 않는다
    forgetDeviceIfAsked(storage);
    configureAnalytics(
      createGtagTransport({
        measurementId,
        origin: window.location.origin,
        referrer: cleanReferrer(document.referrer, window.location.hostname),
        appEnv: appEnvOf(env.apiBaseUrl),
        campaign: campaignOf(window.location.search),
        gtag: browserGtag,
        storage,
      }),
    );
    started = true;
  } catch (error) {
    configureAnalytics(undefined);
    console.warn("[analytics] 켜지 못했어요", error);
  }
}

// 자식 화면의 effect(첫 이벤트)보다 먼저 끼워야 해서 모듈을 불러올 때 켠다
startAnalytics(env.gaMeasurementId);

const subscribeNothing = () => () => undefined;

/**
 * GA 스크립트와 화면 조회. 로그인 콜백 주소에는 인가 코드가 있어 그 화면에서는 스크립트를 부르지 않는다.
 * 그동안의 이벤트는 dataLayer 에 쌓였다가 다음 화면에서 나간다
 */
export function Analytics({ measurementId = env.gaMeasurementId }: { measurementId?: string }) {
  const pathname = usePathname();
  // 서버에서는 켜지 않으니 false. 화면이 뜬 뒤에는 바뀌지 않아 구독할 것이 없다
  const on = useSyncExternalStore(
    subscribeNothing,
    () => started,
    () => false,
  );

  useEffect(() => trackScreen(pathname), [pathname]);

  if (!on || pathname.startsWith("/auth/callback/")) return null;
  return (
    <Script
      src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
      strategy="afterInteractive"
    />
  );
}
