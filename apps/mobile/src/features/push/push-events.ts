import { track } from "@pabom/core/analytics/analytics";
import type { EventParams } from "@pabom/core/analytics/events";

/** 알림 권한을 물은 자리 */
export type PushPermissionEntry = Extract<
  EventParams<"push_permission_result">["entry"],
  "register" | "settings"
>;

const opened = new Set<string>();

/** 앱을 켠 알림은 '마지막 응답'과 '수신 이벤트' 두 길로 올 수 있어 알림마다 한 번만 센다. ID 는 보내지 않는다 */
export function trackPushOpen(notificationId: string) {
  if (opened.has(notificationId)) return;
  opened.add(notificationId);
  track("push_open", {});
}

/** 권한 창에서 고른 답. 창을 닫기만 했으면 허용하지 않은 것이다 */
export function trackPushPermission(
  answer: "granted" | "denied" | "undetermined",
  entry: PushPermissionEntry,
) {
  track("push_permission_result", { result: answer === "granted" ? "granted" : "denied", entry });
}
