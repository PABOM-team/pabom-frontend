import { env } from "../config/env";
import type { EventName, EventParams, UserProperty, UserPropertyValue } from "./events";
import { screenOf } from "./screens";
import { appEnvOf } from "./values";

export type Screen = { name: string; path: string };

/** 실제로 보내는 쪽. 웹은 gtag, 앱은 Firebase 를 끼운다 */
export type AnalyticsTransport = {
  event(name: string, params: Record<string, string | number>): void;
  /** null 은 이름 없는 화면(로그인 콜백 등). 화면 조회를 보내지 않는다 */
  screen(screen: Screen | null): void;
  /** 기기 식별값을 새로 만든다 (탈퇴) */
  reset(): void;
  /** 사람에 붙는 값 */
  userProperty(name: string, value: string): void;
};

/** GA 속성 값 한도. 넘는 값은 GA 가 버리므로 미리 자른다 */
const VALUE_MAX = 100;

let transport: AnalyticsTransport | undefined;
let lastPathname: string | undefined;
/** 마지막으로 보낸 사용자 속성. 목록을 다시 받을 때마다 같은 값을 또 보내지 않는다 */
let sentProperties = new Map<string, string>();

/** 전송기를 끼운다. 끼우지 않으면(수집이 꺼진 환경) 모든 함수가 아무 일도 하지 않는다 */
export function configureAnalytics(next: AnalyticsTransport | undefined) {
  transport = next;
  lastPathname = undefined;
  sentProperties = new Map();
}

/** 분석이 실패해도(광고 차단 등) 로그인·저장은 그대로 되어야 한다 */
function attempt(send: (to: AnalyticsTransport) => void) {
  if (!transport) return;
  try {
    send(transport);
  } catch (error) {
    if (process.env.NODE_ENV !== "production") console.warn("[analytics] 보내지 못했어요", error);
  }
}

const clip = (value: string | number) =>
  typeof value === "string" ? value.slice(0, VALUE_MAX) : value;

export function track<E extends EventName>(name: E, params: EventParams<E>) {
  attempt((to) => {
    const entries = Object.entries<string | number | undefined>(params)
      .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
      .map(([key, value]) => [key, clip(value)]);
    to.event(name, { ...Object.fromEntries(entries), app_env: appEnvOf(env.apiBaseUrl) });
  });
}

/** 화면 조회. 다시 그려질 때 같은 주소로 또 불려도 한 번만 보낸다 */
export function trackScreen(pathname: string) {
  attempt((to) => {
    if (pathname === lastPathname) return;
    lastPathname = pathname;
    to.screen(screenOf(pathname));
  });
}

export function resetAnalytics() {
  attempt((to) => {
    sentProperties = new Map();
    to.reset();
  });
}

export function setUserProperty<P extends UserProperty>(name: P, value: UserPropertyValue<P>) {
  attempt((to) => {
    if (sentProperties.get(name) === value) return;
    to.userProperty(name, value);
    sentProperties = new Map(sentProperties).set(name, value);
  });
}
