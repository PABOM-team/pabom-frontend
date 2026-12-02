import { afterEach, beforeEach, expect, it } from "vitest";
import { configureAnalytics } from "./analytics";
import { createCompleteAttempt, createRecordAttempt } from "./sheet-attempt";

type Sent = [name: string, params: Record<string, string | number>];

let log: Sent[] = [];
let now = 0;
const clock = () => now;
const withoutEnv = (params: Sent[1]) =>
  Object.fromEntries(Object.entries(params).filter(([key]) => key !== "app_env"));
const sent = () => log.map(([name, params]) => [name, withoutEnv(params)]);
const names = () => log.map(([name]) => name);

beforeEach(() => {
  log = [];
  now = 1_000_000;
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: () => undefined,
  });
});
afterEach(() => configureAnalytics(undefined));

const task = { care_item: "FEED", source: "home", overdue: "no" } as const;

it("완료 창을 열고 닫으면 start·exit 가 한 번씩", () => {
  const attempt = createCompleteAttempt(clock);
  attempt.open(task);
  attempt.open(task);
  attempt.dirty(true);
  attempt.close();
  attempt.close();
  expect(sent()).toEqual([
    ["task_complete_start", task],
    ["task_complete_exit", { care_item: "FEED", source: "home", dirty: "yes" }],
  ]);
});

it("저장에 성공하면 걸린 초를 돌려주고, 그 뒤 닫혀도 exit 는 없다", () => {
  const attempt = createCompleteAttempt(clock);
  attempt.open(task);
  now += 12_400;
  expect(attempt.succeed()).toBe(12);
  attempt.close();
  expect(names()).toEqual(["task_complete_start"]);
});

it("다시 열면 새 시도이고 시간도 새로 잰다", () => {
  const attempt = createCompleteAttempt(clock);
  attempt.open(task);
  attempt.close();
  now += 60_000;
  attempt.open(task);
  now += 3_000;
  expect(attempt.succeed()).toBe(3);
  expect(names()).toEqual(["task_complete_start", "task_complete_exit", "task_complete_start"]);
});

it("입력 여부는 시도마다 새로 센다", () => {
  const attempt = createCompleteAttempt(clock);
  attempt.open(task);
  attempt.dirty(true);
  attempt.close();
  attempt.open(task);
  attempt.close();
  expect(sent().at(-1)).toEqual([
    "task_complete_exit",
    { care_item: "FEED", source: "home", dirty: "no" },
  ]);
});

it("cancel 은 아무것도 보내지 않고 시도를 끝낸다", () => {
  const attempt = createCompleteAttempt(clock);
  attempt.open(task);
  attempt.cancel();
  attempt.close();
  expect(names()).toEqual(["task_complete_start"]);
});

it("열지 않은 시도의 succeed 는 undefined", () => {
  expect(createCompleteAttempt(clock).succeed()).toBeUndefined();
});

const home = { entry: "home_add", preset_pet: "no" } as const;

it("기록 창: 단계는 처음 들어갈 때만, exit 는 마지막 단계로", () => {
  const attempt = createRecordAttempt(clock);
  attempt.open(home);
  (["who", "what", "who", "what", "value"] as const).forEach((step) => attempt.step(step));
  attempt.close();
  expect(sent()).toEqual([
    ["record_start", home],
    ["record_step", { step_name: "who", entry: "home_add" }],
    ["record_step", { step_name: "what", entry: "home_add" }],
    ["record_step", { step_name: "value", entry: "home_add" }],
    ["record_exit", { step_name: "value", dirty: "no", entry: "home_add" }],
  ]);
});

it("기록 창: 다시 열면 단계 기억도 새로 시작한다", () => {
  const attempt = createRecordAttempt(clock);
  attempt.open(home);
  attempt.step("what");
  attempt.close();
  attempt.open(home);
  attempt.step("what");
  expect(names()).toEqual([
    "record_start",
    "record_step",
    "record_exit",
    "record_start",
    "record_step",
  ]);
});

it("기록 창: 저장하면 걸린 초를 돌려주고 닫혀도 exit 가 없다", () => {
  const attempt = createRecordAttempt(clock);
  attempt.open(home);
  attempt.step("what");
  attempt.dirty(true);
  now += 45_000;
  expect(attempt.succeed()).toBe(45);
  attempt.close();
  attempt.step("value");
  expect(names()).toEqual(["record_start", "record_step"]);
});

it("기록 창: 열기 전 단계·입력은 무시한다", () => {
  const attempt = createRecordAttempt(clock);
  attempt.step("who");
  attempt.dirty(true);
  attempt.close();
  expect(log).toEqual([]);
});
