import { track } from "./analytics";
import type { EventParams } from "./events";
import { yesNo } from "./values";

type StepName = EventParams<"pet_register_step">["step_name"];

const STEP_NAMES: readonly StepName[] = ["group", "species", "basic"];

const stepName = (step: number): StepName => STEP_NAMES[step - 1] ?? "group";

/**
 * 개체 등록 한 번의 시작·단계·완료·이탈.
 * 나가는 길이 닫기 버튼, 뒤로 버튼, 밀어서 뒤로 등 여러 가지라 이탈은 화면이 사라질 때 잡는다
 */
export function createRegisterTracker(
  entry: "onboarding" | "in_app" | "handover",
  /** 인계 카드로 등록하면 분류·종 단계 없이 기본 정보부터다 */
  firstStep: StepName = "group",
) {
  const entered = new Set<StepName>([firstStep]);
  let current: StepName = firstStep;
  let changed = false;
  let started = false;
  let completed = false;
  /** 완료·나중에·이탈 중 하나로 끝났는지 */
  let ended = false;
  let leaving: ReturnType<typeof setTimeout> | undefined;

  return {
    mount() {
      // 개발 모드(StrictMode)는 화면을 한 번 떼었다 다시 붙인다. 진짜로 나간 것이 아니다
      clearTimeout(leaving);
      if (started) return;
      started = true;
      track("pet_register_start", { entry });
    },
    step(step: number) {
      current = stepName(step);
      if (entered.has(current)) return;
      entered.add(current);
      track("pet_register_step", { step_name: current, entry });
    },
    dirty(value: boolean) {
      changed = value;
    },
    /** 저장 중에 화면을 나갔어도 등록은 된 것이라, 이탈 뒤에 와도 보낸다 */
    complete(params: Omit<EventParams<"pet_register_complete">, "entry">) {
      if (completed) return;
      completed = true;
      ended = true;
      track("pet_register_complete", { entry, ...params });
    },
    later() {
      ended = true;
      track("pet_register_later", {});
    },
    fail(reason: string) {
      track("pet_register_fail", { reason });
    },
    unmount() {
      clearTimeout(leaving);
      leaving = setTimeout(() => {
        if (ended) return;
        ended = true;
        track("pet_register_exit", { step_name: current, dirty: yesNo(changed) });
      }, 0);
    },
  };
}

export type RegisterTracker = ReturnType<typeof createRegisterTracker>;
