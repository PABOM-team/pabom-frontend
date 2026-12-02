import { useEffect } from "react";
import { track } from "@pabom/core/analytics/analytics";
import { failReason } from "@pabom/core/analytics/values";
import { getApiError, isOfflineError } from "@pabom/core/api/errors";

/**
 * 데이터를 못 불러와 '다시 불러오기'를 보여 주는 동안 붙어 있는 부품에서 부른다.
 * 보이기 시작할 때 한 번 센다. 다시 그려져도 세지 않고, 회복했다 다시 실패하면 또 센다
 */
export function useLoadFail(screen: string, error: unknown) {
  useEffect(() => {
    track("load_fail", {
      screen,
      reason: failReason({ code: getApiError(error)?.code, offline: isOfflineError(error) }),
    });
    // 오류가 바뀌어도(다시 불러오기 실패) 같은 실패 화면이다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);
}
