import type { Task } from "../domain/today";
import type { YesNo } from "./events";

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
