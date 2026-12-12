import { track } from "./analytics";
import type { EventParams, HandoverStep } from "./events";

/**
 * 인계 카드 만들기 한 번의 시작·단계·완료·이탈 (어느 단계에서 그만두는지).
 * 나가는 길이 닫기·뒤로·밀어서 뒤로로 여러 가지라 이탈은 화면이 사라질 때 잡는다 (register-tracker.ts 와 같다)
 */
export function createHandoverTracker() {
  const entered = new Set<HandoverStep>(["scope"]);
  let current: HandoverStep = "scope";
  let started = false;
  let ended = false;
  let leaving: ReturnType<typeof setTimeout> | undefined;

  return {
    mount() {
      // 개발 모드(StrictMode)는 화면을 한 번 떼었다 다시 붙인다
      clearTimeout(leaving);
      if (started) return;
      started = true;
      track("handover_start", {});
    },
    step(step: HandoverStep) {
      current = step;
      if (entered.has(step)) return;
      entered.add(step);
      track("handover_step", { step_name: step });
    },
    complete(params: EventParams<"handover_create">) {
      ended = true;
      track("handover_create", params);
    },
    unmount() {
      clearTimeout(leaving);
      leaving = setTimeout(() => {
        if (ended) return;
        ended = true;
        track("handover_exit", { step_name: current });
      }, 0);
    },
  };
}
