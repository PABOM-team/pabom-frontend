import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics, resetAnalytics, setUserProperty, track } from "./analytics";

const silentWarn = () => vi.spyOn(console, "warn").mockImplementation(() => undefined);

beforeEach(() => void silentWarn());
afterEach(() => {
  configureAnalytics(undefined);
  vi.restoreAllMocks();
});

const recorder = () => ({ event: vi.fn(), screen: vi.fn(), reset: vi.fn(), userProperty: vi.fn() });

it("전송기가 없으면 아무 일도 하지 않는다", () => {
  expect(() => track("login_start", { method: "kakao" })).not.toThrow();
  expect(() => resetAnalytics()).not.toThrow();
});

it("모든 이벤트에 app_env 를 붙인다", () => {
  const transport = recorder();
  configureAnalytics(transport);
  track("login_start", { method: "kakao" });
  expect(transport.event).toHaveBeenCalledWith("login_start", { method: "kakao", app_env: "dev" });
});

it("전송기가 예외를 던져도 밖으로 나오지 않는다", () => {
  const boom = () => {
    throw new Error("blocked");
  };
  configureAnalytics({ event: boom, screen: boom, reset: boom, userProperty: boom });
  expect(() => track("welcome_view", {})).not.toThrow();
  expect(() => resetAnalytics()).not.toThrow();
  expect(() => setUserProperty("reminder_on", "yes")).not.toThrow();
});

it("100자가 넘는 문자열은 자른다", () => {
  const transport = recorder();
  configureAnalytics(transport);
  track("task_skip", { care_item: "A".repeat(150), has_reason: "no", skip_reason: "none" });
  expect(transport.event.mock.calls[0]![1].care_item).toHaveLength(100);
});

it("숫자는 숫자 그대로 보낸다", () => {
  const transport = recorder();
  configureAnalytics(transport);
  track("record_add", {
    care_item: "FEED",
    pet_count: 3,
    has_memo: "no",
    has_photo: "no",
    backdated: "no",
  });
  expect(transport.event.mock.calls[0]![1].pet_count).toBe(3);
});

it("식별값 초기화를 전송기에 넘긴다", () => {
  const transport = recorder();
  configureAnalytics(transport);
  resetAnalytics();
  expect(transport.reset).toHaveBeenCalledOnce();
});

it("값이 undefined 인 속성은 보내지 않는다", () => {
  const transport = recorder();
  configureAnalytics(transport);
  track("record_add", {
    care_item: "FEED",
    pet_count: 1,
    ...({ extra: undefined } as object),
  } as never);
  expect(Object.keys(transport.event.mock.calls[0]![1])).not.toContain("extra");
});

it("사용자 속성은 바뀔 때만 보내고, 초기화 뒤에는 다시 보낸다", () => {
  const transport = recorder();
  configureAnalytics(transport);
  setUserProperty("reminder_on", "yes");
  setUserProperty("reminder_on", "yes");
  setUserProperty("reminder_on", "no");
  resetAnalytics();
  setUserProperty("reminder_on", "no");
  expect(transport.userProperty.mock.calls).toEqual([
    ["reminder_on", "yes"],
    ["reminder_on", "no"],
    ["reminder_on", "no"],
  ]);
});

it("전송기를 다시 끼우면 사용자 속성을 다시 보낸다", () => {
  const first = recorder();
  configureAnalytics(first);
  setUserProperty("pet_count_band", "1");
  const second = recorder();
  configureAnalytics(second);
  setUserProperty("pet_count_band", "1");
  expect(second.userProperty).toHaveBeenCalledWith("pet_count_band", "1");
});
