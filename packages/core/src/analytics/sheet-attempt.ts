import { track } from "./analytics";
import type { EventParams, RecordStep } from "./events";
import { durationSec, yesNo } from "./values";

type Attempt<P> = {
  params: P;
  key: string;
  openedAt: number;
  dirty: boolean;
  /** 저장 요청이 나가 있다 */
  saving: boolean;
  /** 저장 중에 창이 닫혔다. 결과를 보고 이탈인지 정한다 */
  closed: boolean;
};

/**
 * 창 한 번 열기 = 시도 한 번. 창은 늘 붙어 있고 열림 값만 바뀌어서, 여는 곳·닫는 곳에서 직접 부른다.
 * - 저장에 성공하면 닫혀도 이탈이 아니다. 저장 중에 닫히면 결과가 올 때까지 이탈을 미룬다
 * - 다른 할 일(key)의 결과는 지금 시도를 건드리지 않는다
 */
function createAttempt<P>({
  clock,
  onOpen,
  onExit,
}: {
  clock: () => number;
  onOpen: (params: P) => void;
  onExit: (attempt: Attempt<P>) => void;
}) {
  let current: Attempt<P> | null = null;
  const mine = (key: string) => current !== null && current.key === key;
  const exit = () => {
    if (current) onExit(current);
    current = null;
  };

  return {
    /** 같은 할 일이 이미 열려 있으면 무시하고, 남은 다른 시도는 버린다 (결과가 오지 않은 경쟁 상황) */
    open(params: P, key: string) {
      if (mine(key) && !current?.closed) return;
      current = { params, key, openedAt: clock(), dirty: false, saving: false, closed: false };
      onOpen(params);
    },
    dirty(value: boolean) {
      if (current) current = { ...current, dirty: value };
    },
    saving(key: string) {
      if (current && mine(key)) current = { ...current, saving: true };
    },
    /** 저장 성공. 걸린 초를 돌려준다 */
    succeed(key: string) {
      if (!current || !mine(key)) return undefined;
      const seconds = durationSec(current.openedAt, clock());
      current = null;
      return seconds;
    },
    /** 저장 실패. 이미 닫혔으면 그때 이탈로 센다 */
    fail(key: string) {
      if (!current || !mine(key)) return;
      if (current.closed) exit();
      else current = { ...current, saving: false };
    },
    /** 이탈도 성공도 아닌 끝 (다른 기기에서 이미 기록함) */
    cancel(key: string) {
      if (mine(key)) current = null;
    },
    close() {
      if (!current || current.closed) return;
      if (current.saving) current = { ...current, closed: true };
      else exit();
    },
    /** 지금 시도 (기록 창의 단계 기억용) */
    peek: () => current,
    update(next: Attempt<P>) {
      current = next;
    },
  };
}

/** 할 일 완료 창. key 는 할 일(routineId) */
export function createCompleteAttempt(clock: () => number = Date.now) {
  const attempt = createAttempt<EventParams<"task_complete_start">>({
    clock,
    onOpen: (params) => track("task_complete_start", params),
    onExit: ({ params: { care_item, source }, dirty }) =>
      track("task_complete_exit", { care_item, source, dirty: yesNo(dirty) }),
  });
  return {
    open: attempt.open,
    dirty: attempt.dirty,
    saving: attempt.saving,
    succeed: attempt.succeed,
    fail: attempt.fail,
    cancel: attempt.cancel,
    close: attempt.close,
  };
}

export type CompleteAttempt = ReturnType<typeof createCompleteAttempt>;

type RecordParams = EventParams<"record_start"> & {
  step: RecordStep | null;
  entered: ReadonlySet<RecordStep>;
};

/** 기록 추가 창은 한 화면에 하나라 key 가 없다. 단계는 시도마다 처음 들어간 것만 센다 */
export function createRecordAttempt(clock: () => number = Date.now) {
  const KEY = "record";
  const attempt = createAttempt<RecordParams>({
    clock,
    onOpen: ({ entry, preset_pet }) => track("record_start", { entry, preset_pet }),
    onExit: ({ params: { step, entry }, dirty }) =>
      track("record_exit", { step_name: step ?? "who", dirty: yesNo(dirty), entry }),
  });
  return {
    open: (params: EventParams<"record_start">) =>
      attempt.open({ ...params, step: null, entered: new Set() }, KEY),
    step(step: RecordStep) {
      const current = attempt.peek();
      if (!current || current.closed) return;
      const { entered, entry } = current.params;
      attempt.update({
        ...current,
        params: { ...current.params, step, entered: new Set([...entered, step]) },
      });
      if (!entered.has(step)) track("record_step", { step_name: step, entry });
    },
    dirty: attempt.dirty,
    saving: () => attempt.saving(KEY),
    succeed: () => attempt.succeed(KEY),
    fail: () => attempt.fail(KEY),
    close: attempt.close,
  };
}

export type RecordAttempt = ReturnType<typeof createRecordAttempt>;
