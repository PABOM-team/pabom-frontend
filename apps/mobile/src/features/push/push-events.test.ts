import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AnalyticsTransport } from "@pabom/core/analytics/analytics";

type Sent = [name: string, params: Record<string, string | number>];
let log: Sent[] = [];
const names = () => log.map(([name]) => name);

/** 앱을 새로 켠 것처럼 모듈을 처음부터 불러온다 */
async function openApp() {
  vi.resetModules();
  const { configureAnalytics } = await import("@pabom/core/analytics/analytics");
  const transport: AnalyticsTransport = {
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: () => undefined,
  };
  configureAnalytics(transport);
  return import("./push-events");
}

beforeEach(() => void (log = []));
afterEach(() => void vi.resetModules());

it("같은 알림이 두 길로 와도 한 번만 연 것으로 센다", async () => {
  const { trackPushOpen } = await openApp();
  trackPushOpen("n1", 1000, "/home");
  trackPushOpen("n1", 1000, "/home");
  trackPushOpen("n2", 1000, "/home");
  expect(names()).toEqual(["push_open", "push_open"]);
});

it("서버가 같은 tag 를 다시 써도 다른 날 온 알림은 따로 센다", async () => {
  const { trackPushOpen } = await openApp();
  trackPushOpen("care", 1000, "/home");
  trackPushOpen("care", 1000, "/home");
  trackPushOpen("care", 2000, "/home");
  expect(names()).toEqual(["push_open", "push_open"]);
});

it("알림 ID 는 나가지 않는다", async () => {
  const { trackPushOpen } = await openApp();
  trackPushOpen("secret-id", 1000, "/pets/secret-id");
  expect(log).toHaveLength(1);
  expect(JSON.stringify(log)).not.toContain("secret-id");
});

it.each([
  ["granted", "granted"],
  ["denied", "denied"],
  ["undetermined", "denied"],
] as const)("권한 창의 답 %s → %s", async (from, result) => {
  const { trackPushPermission } = await openApp();
  trackPushPermission(from, "settings");
  expect(log).toEqual([["push_permission_result", { result, entry: "settings", app_env: "dev" }]]);
});

it.each([
  ["/home", "home"],
  ["/pets/123", "pet_detail"],
  [undefined, "other"],
  ["https://evil.example/home", "other"],
] as const)("알림이 연 주소 %s 는 화면 이름 %s 로만 보낸다", async (path, screen) => {
  const { trackPushOpen } = await openApp();
  trackPushOpen("n1", 1000, path);
  expect(log).toEqual([["push_open", { screen, app_env: "dev" }]]);
});
