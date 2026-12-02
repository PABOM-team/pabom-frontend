import { track } from "@pabom/core/analytics/analytics";
import type { EventParams } from "@pabom/core/analytics/events";
import { screenOf } from "@pabom/core/analytics/screens";

/** 알림 권한을 물은 자리 */
export type PushPermissionEntry = Extract<
  EventParams<"push_permission_result">["entry"],
  "register" | "settings"
>;

const opened = new Set<string>();

/**
 * 앱을 켠 알림은 '마지막 응답'과 '수신 이벤트' 두 길로 올 수 있어 알림마다 한 번만 센다. ID 는 보내지 않는다.
 * Android 의 ID 는 서버가 정한 tag 일 수 있어 여러 알림이 같은 값을 쓰기도 한다. 온 시각을 함께 본다
 */
export function trackPushOpen(
  notificationId: string,
  receivedAt: number,
  path: string | undefined,
) {
  const key = `${notificationId}@${receivedAt}`;
  if (opened.has(key)) return;
  opened.add(key);
  // 앱 안 주소만 화면 이름으로 바꾼다. 개체 ID 같은 주소 값은 나가지 않는다
  const screen = path?.startsWith("/") ? (screenOf(path)?.name ?? "other") : "other";
  track("push_open", { screen });
}

/** 권한 창에서 고른 답. 창을 닫기만 했으면 허용하지 않은 것이다 */
export function trackPushPermission(
  answer: "granted" | "denied" | "undetermined",
  entry: PushPermissionEntry,
) {
  track("push_permission_result", { result: answer === "granted" ? "granted" : "denied", entry });
}
