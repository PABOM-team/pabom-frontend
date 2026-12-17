import { useEffect } from "react";
import { track } from "@pabom/core/analytics/analytics";
import type { EventParams } from "@pabom/core/analytics/events";

/** 문제 화면·배너가 보이기 시작할 때 한 번 센다. 보이는 동안 붙어 있는 부품에서 부른다 */
export function useAppProblem(kind: EventParams<"app_problem">["kind"]) {
  useEffect(() => track("app_problem", { kind }), [kind]);
}
