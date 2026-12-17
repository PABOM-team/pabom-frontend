import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics } from "./analytics";
import { createRegisterTracker } from "./register-tracker";

type Sent = [name: string, params: Record<string, string | number>];

let log: Sent[] = [];
const withoutEnv = (params: Sent[1]) =>
  Object.fromEntries(Object.entries(params).filter(([key]) => key !== "app_env"));
const sent = () => log.map(([name, params]) => [name, withoutEnv(params)]);
const names = () => log.map(([name]) => name);

const done = {
  species: "crested_gecko",
  stage_known: "yes",
  has_photo: "no",
  has_weight: "no",
} as const;

beforeEach(() => {
  vi.useFakeTimers();
  log = [];
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: () => undefined,
  });
});
afterEach(() => {
  configureAnalytics(undefined);
  vi.useRealTimers();
});

it("단계는 처음 들어갈 때만 보낸다", () => {
  const tracker = createRegisterTracker("onboarding");
  tracker.mount();
  [2, 1, 2, 3, 2, 3].forEach((step) => tracker.step(step));
  expect(sent()).toEqual([
    ["pet_register_start", { entry: "onboarding" }],
    ["pet_register_step", { step_name: "species", entry: "onboarding" }],
    ["pet_register_step", { step_name: "basic", entry: "onboarding" }],
  ]);
});

it("화면이 사라지면 지금 단계로 exit 하나", () => {
  const tracker = createRegisterTracker("in_app");
  tracker.mount();
  tracker.step(2);
  tracker.dirty(true);
  tracker.unmount();
  vi.runAllTimers();
  expect(sent().at(-1)).toEqual(["pet_register_exit", { step_name: "species", dirty: "yes" }]);
});

it("뒤로 돌아가서 나가면 돌아간 단계로 남는다", () => {
  const tracker = createRegisterTracker("in_app");
  tracker.mount();
  [2, 3, 1].forEach((step) => tracker.step(step));
  tracker.unmount();
  vi.runAllTimers();
  expect(sent().at(-1)).toEqual(["pet_register_exit", { step_name: "group", dirty: "no" }]);
});

it("개발 모드의 이중 마운트는 start 하나, exit 없음", () => {
  const tracker = createRegisterTracker("in_app");
  tracker.mount();
  tracker.unmount();
  tracker.mount();
  vi.runAllTimers();
  expect(sent()).toEqual([["pet_register_start", { entry: "in_app" }]]);
});

it("두 번 사라져도 exit 는 하나", () => {
  const tracker = createRegisterTracker("in_app");
  tracker.mount();
  tracker.unmount();
  vi.runAllTimers();
  tracker.unmount();
  vi.runAllTimers();
  expect(names()).toEqual(["pet_register_start", "pet_register_exit"]);
});

it("등록을 마치고 닫으면 exit 가 없다", () => {
  const tracker = createRegisterTracker("onboarding");
  tracker.mount();
  tracker.complete(done);
  tracker.unmount();
  vi.runAllTimers();
  expect(names()).toEqual(["pet_register_start", "pet_register_complete"]);
});

it("'나중에 할게요'로 닫으면 exit 가 없다", () => {
  const tracker = createRegisterTracker("onboarding");
  tracker.mount();
  tracker.later();
  tracker.unmount();
  vi.runAllTimers();
  expect(names()).toEqual(["pet_register_start", "pet_register_later"]);
});

it("실패한 뒤 나가면 fail 과 exit 가 둘 다 남는다", () => {
  const tracker = createRegisterTracker("in_app");
  tracker.mount();
  tracker.fail("offline");
  tracker.unmount();
  vi.runAllTimers();
  expect(sent()).toEqual([
    ["pet_register_start", { entry: "in_app" }],
    ["pet_register_fail", { reason: "offline" }],
    ["pet_register_exit", { step_name: "group", dirty: "no" }],
  ]);
});

it("완료는 두 번 불려도 하나다", () => {
  const tracker = createRegisterTracker("in_app");
  tracker.mount();
  tracker.complete(done);
  tracker.complete(done);
  expect(sent().slice(1)).toEqual([["pet_register_complete", { entry: "in_app", ...done }]]);
});

it("저장이 끝나기 전에 화면이 사라졌다면 exit 뒤에 complete 도 남는다", () => {
  const tracker = createRegisterTracker("in_app");
  tracker.mount();
  tracker.unmount();
  vi.runAllTimers();
  tracker.complete(done);
  expect(names()).toEqual(["pet_register_start", "pet_register_exit", "pet_register_complete"]);
});
