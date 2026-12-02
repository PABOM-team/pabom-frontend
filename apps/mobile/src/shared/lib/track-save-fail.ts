import { track } from "@pabom/core/analytics/analytics";
import type { EventParams } from "@pabom/core/analytics/events";
import { careItemValue, failReason } from "@pabom/core/analytics/values";
import { getApiError, isOfflineError } from "@pabom/core/api/errors";

/** 저장·삭제·변경 실패 (이용 통계). 오류 문구 대신 백엔드 오류 코드만 남긴다 */
export function trackSaveFail(
  target: EventParams<"save_fail">["target"],
  action: EventParams<"save_fail">["action"],
  error: unknown,
  careItem?: string,
) {
  track("save_fail", {
    target,
    action,
    care_item: careItem === undefined ? undefined : careItemValue(careItem),
    reason: failReason({ code: getApiError(error)?.code, offline: isOfflineError(error) }),
  });
}
