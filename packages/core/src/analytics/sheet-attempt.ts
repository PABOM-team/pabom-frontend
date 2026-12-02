import { track } from "./analytics";
import type { EventParams } from "./events";
import { durationSec, yesNo } from "./values";

/**
 * 할 일 완료 창 한 번 열기 = 시도 한 번. 창은 늘 붙어 있고 열림 값만 바뀌어서,
 * 화면이 붙고 떨어질 때가 아니라 여는 곳·닫는 곳에서 직접 부른다.
 * 저장에 성공하면 닫혀도 이탈로 세지 않는다
 */
export function createCompleteAttempt(clock: () => number = Date.now) {
  let current: { params: EventParams<"task_complete_start">; openedAt: number; dirty: boolean } | null =
    null;

  return {
    open(params: EventParams<"task_complete_start">) {
      if (current) return;
      current = { params, openedAt: clock(), dirty: false };
      track("task_complete_start", params);
    },
    dirty(value: boolean) {
      if (current) current = { ...current, dirty: value };
    },
    /** 저장 성공. 걸린 초를 돌려준다 */
    succeed() {
      if (!current) return undefined;
      const seconds = durationSec(current.openedAt, clock());
      current = null;
      return seconds;
    },
    /** 이탈도 성공도 아닌 끝 (다른 기기에서 이미 기록함) */
    cancel() {
      current = null;
    },
    close() {
      if (!current) return;
      const { care_item, source } = current.params;
      track("task_complete_exit", { care_item, source, dirty: yesNo(current.dirty) });
      current = null;
    },
  };
}

export type CompleteAttempt = ReturnType<typeof createCompleteAttempt>;
