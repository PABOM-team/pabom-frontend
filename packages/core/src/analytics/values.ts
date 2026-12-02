import { SKIP_REASON_CODE, type SkipReasonCode } from "../domain/backend";
import type { Task } from "../domain/today";
import type { UserPropertyValue, YesNo } from "./events";

/** 백엔드 코드 모양. 이 모양이 아니면 사람이 적은 글일 수 있어 보내지 않는다 */
const CODE = /^[A-Z][A-Z0-9_]{0,39}$/;

export const yesNo = (value: boolean): YesNo => (value ? "yes" : "no");

export const careItemValue = (code: string) => (CODE.test(code) ? code : "OTHER");

/** 실패 이유. 오류 문구 대신 백엔드 오류 코드만 보낸다 */
export const failReason = ({
  code,
  offline,
}: {
  code: string | null | undefined;
  offline: boolean;
}) => (offline ? "offline" : code && CODE.test(code) ? code : "unknown");

/** 화면에 'n일 지남'으로 보이는 할 일인지. 미룬 할 일은 지난 것으로 치지 않는다 (task-sheet.tsx 와 같은 기준) */
export const isTaskOverdue = (task: Pick<Task, "state" | "originalDueOn" | "overdueDays">) =>
  task.state === "todo" && !task.originalDueOn && task.overdueDays > 0;

/** 운영과 그 밖을 GA 에서 나눈다. 웹·앱이 같은 값을 갖고 있는 API 주소로 정한다 */
export const appEnvOf = (apiBaseUrl: string): "prod" | "dev" =>
  apiBaseUrl === "https://api.pabom.app" ? "prod" : "dev";

/** 창을 연 때부터 저장까지 걸린 초. 앱을 내려 둔 시간이 섞이지 않게 30분에서 자른다 */
export const durationSec = (startMs: number, endMs: number) =>
  Math.min(1800, Math.max(0, Math.round((endMs - startMs) / 1000)));

export const petCountBand = (count: number): UserPropertyValue<"pet_count_band"> =>
  count <= 0 ? "0" : count === 1 ? "1" : count <= 3 ? "2-3" : "4+";

/** 건너뛰기 이유 칩의 코드. 칩이 아닌 글은 보내지 않는다 */
export const skipReasonValue = (label: string | null): SkipReasonCode | "none" =>
  (label && SKIP_REASON_CODE[label as keyof typeof SKIP_REASON_CODE]) || "none";

const DAY_MS = 86_400_000;

export const daysSince = (iso: string, nowMs: number) => {
  const start = Date.parse(iso);
  return Number.isNaN(start) ? 0 : Math.max(0, Math.floor((nowMs - start) / DAY_MS));
};

export const reminderTimeValue = (time: string) =>
  /^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : "other";
