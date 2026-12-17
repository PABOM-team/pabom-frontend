import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  configureAnalytics,
  resetAnalytics,
  track,
  setUserProperty,
  trackScreen,
} from "@pabom/core/analytics/analytics";
import { startAnalytics, type Firebase } from "./analytics";

const ANALYTICS = { app: "pabom" };

/** 부른 함수를 순서대로 모으는 가짜 Firebase. 첫 인자(analytics)는 빼고 남긴다 */
function fakeFirebase(over: Partial<Record<keyof Firebase, unknown>> = {}) {
  const calls: unknown[][] = [];
  const record =
    (name: string) =>
    (_analytics: unknown, ...args: unknown[]) => {
      calls.push([name, ...args]);
      return Promise.resolve();
    };
  const firebase = {
    getApps: () => [{}],
    getAnalytics: () => ANALYTICS,
    logEvent: record("logEvent"),
    logScreenView: record("logScreenView"),
    resetAnalyticsData: record("resetAnalyticsData"),
    setAnalyticsCollectionEnabled: record("setAnalyticsCollectionEnabled"),
    setConsent: record("setConsent"),
    setDefaultEventParameters: record("setDefaultEventParameters"),
    setUserProperty: record("setUserProperty"),
    ...over,
  } as unknown as Firebase;
  return { calls, firebase };
}

const start = (firebase: Firebase, enabled = true) =>
  startAnalytics({ enabled, appEnv: "prod", load: () => firebase });

const unhandled = vi.fn();

beforeEach(() => {
  unhandled.mockClear();
  process.on("unhandledRejection", unhandled);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  process.off("unhandledRejection", unhandled);
  configureAnalytics(undefined);
  vi.restoreAllMocks();
});

it("켜지면 광고 동의를 끄고 환경을 붙인 뒤 수집을 켠다", async () => {
  const { calls, firebase } = fakeFirebase();
  start(firebase);
  await vi.waitFor(() => expect(calls).toHaveLength(3));
  expect(calls).toEqual([
    [
      "setConsent",
      {
        analytics_storage: true,
        ad_storage: false,
        ad_user_data: false,
        ad_personalization: false,
      },
    ],
    ["setDefaultEventParameters", { app_env: "prod" }],
    ["setAnalyticsCollectionEnabled", true],
  ]);
});

it("이벤트를 Firebase 로 보낸다", async () => {
  const { calls, firebase } = fakeFirebase();
  start(firebase);
  track("login_start", { method: "kakao" });
  await vi.waitFor(() =>
    expect(calls).toContainEqual(["logEvent", "login_start", { method: "kakao", app_env: "dev" }]),
  );
});

it("수집이 켜지기 전에 온 이벤트도 켜진 뒤에 온 순서대로 나간다", async () => {
  const gate: { open: () => void } = { open: () => undefined };
  const { calls, firebase } = fakeFirebase({
    setAnalyticsCollectionEnabled: () =>
      new Promise<void>((resolve) => {
        gate.open = () => {
          calls.push(["enabled"]);
          resolve();
        };
      }),
  });
  start(firebase);
  trackScreen("/welcome");
  track("welcome_view", {});
  await new Promise((resolve) => setTimeout(resolve, 5));
  expect(calls.map(([name]) => name)).not.toContain("logEvent");
  gate.open();
  await vi.waitFor(() => expect(calls.map(([name]) => name)).toContain("logEvent"));
  expect(calls.map(([name]) => name)).toEqual([
    "setConsent",
    "setDefaultEventParameters",
    "enabled",
    "logScreenView",
    "logEvent",
  ]);
});

it("화면은 이름만 보내고 개체 ID 는 나가지 않는다", async () => {
  const { calls, firebase } = fakeFirebase();
  start(firebase);
  trackScreen("/pets/987654");
  await vi.waitFor(() =>
    expect(calls).toContainEqual([
      "logScreenView",
      { screen_name: "pet_detail", screen_class: "pet_detail" },
    ]),
  );
  expect(JSON.stringify(calls)).not.toContain("987654");
});

it("이름 없는 화면은 보내지 않는다", async () => {
  const { calls, firebase } = fakeFirebase();
  start(firebase);
  trackScreen("/auth/callback/kakao");
  await new Promise((resolve) => setTimeout(resolve, 5));
  expect(calls.map(([name]) => name)).not.toContain("logScreenView");
});

it("초기화하면 기본값이 함께 지워지니 다시 붙인다", async () => {
  const { calls, firebase } = fakeFirebase();
  start(firebase);
  await vi.waitFor(() => expect(calls).toHaveLength(3));
  resetAnalytics();
  await vi.waitFor(() =>
    expect(calls.slice(3)).toEqual([
      ["resetAnalyticsData"],
      ["setDefaultEventParameters", { app_env: "prod" }],
    ]),
  );
});

it("꺼져 있으면 예전에 켠 값이 기기에 남지 않게 수집을 끄기만 한다", async () => {
  const { calls, firebase } = fakeFirebase();
  start(firebase, false);
  track("welcome_view", {});
  trackScreen("/home");
  await Promise.resolve();
  expect(calls).toEqual([["setAnalyticsCollectionEnabled", false]]);
});

it("Firebase 파일이 없는 빌드는 켜짐이어도 아무것도 부르지 않는다", () => {
  const getAnalytics = vi.fn();
  const { calls, firebase } = fakeFirebase({ getApps: () => [], getAnalytics });
  start(firebase);
  track("welcome_view", {});
  expect(calls).toEqual([]);
  expect(getAnalytics).not.toHaveBeenCalled();
});

it("네이티브 모듈이 없는 개발 앱에서도 앱은 켜진다", () => {
  const load = () => {
    throw new Error("RNFBAppModule not found");
  };
  expect(() => startAnalytics({ enabled: true, appEnv: "dev", load })).not.toThrow();
  expect(() => track("welcome_view", {})).not.toThrow();
});

it.each([
  "setConsent",
  "setDefaultEventParameters",
  "setAnalyticsCollectionEnabled",
  "logEvent",
  "logScreenView",
  "resetAnalyticsData",
])("%s 가 거절돼도 처리되지 않은 거절이 없다", async (name) => {
  const { firebase } = fakeFirebase({ [name]: () => Promise.reject(new Error("native")) });
  start(firebase);
  track("welcome_view", {});
  trackScreen("/home");
  resetAnalytics();
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(unhandled).not.toHaveBeenCalled();
});

it.each(["setConsent", "setAnalyticsCollectionEnabled", "getAnalytics", "getApps"])(
  "%s 가 바로 예외를 던져도 앱은 켜진다",
  (name) => {
    const { firebase } = fakeFirebase({
      [name]: () => {
        throw new Error("native");
      },
    });
    expect(() => start(firebase)).not.toThrow();
  },
);

it("광고 동의를 끄지 못하면 수집을 켜지 않는다", async () => {
  const { calls, firebase } = fakeFirebase({
    setConsent: () => Promise.reject(new Error("native")),
  });
  start(firebase);
  track("welcome_view", {});
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(calls).not.toContainEqual(["setAnalyticsCollectionEnabled", true]);
  expect(calls.map(([name]) => name)).not.toContain("logEvent");
});

it("꺼짐으로 다시 부르면 앞서 끼운 전송기가 빠진다", async () => {
  const { calls, firebase } = fakeFirebase();
  start(firebase);
  start(firebase, false);
  track("welcome_view", {});
  await new Promise((resolve) => setTimeout(resolve, 5));
  expect(calls.map(([name]) => name)).not.toContain("logEvent");
});

it("사용자 속성을 Firebase 로 보낸다", async () => {
  const { calls, firebase } = fakeFirebase();
  start(firebase);
  setUserProperty("reminder_on", "yes");
  await vi.waitFor(() => expect(calls).toContainEqual(["setUserProperty", "reminder_on", "yes"]));
});

it("꺼져 있으면 사용자 속성도 보내지 않는다", async () => {
  const { calls, firebase } = fakeFirebase();
  start(firebase, false);
  setUserProperty("reminder_on", "yes");
  await Promise.resolve();
  expect(calls.map(([name]) => name)).not.toContain("setUserProperty");
});
