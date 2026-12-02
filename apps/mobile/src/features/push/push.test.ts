import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics } from "@pabom/core/analytics/analytics";

const os = vi.hoisted(() => ({
  get: vi.fn(),
  request: vi.fn(),
}));
vi.mock("expo-constants", () => ({ default: {} }));
vi.mock("expo-secure-store", () => ({}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" }, Linking: {} }));
vi.mock("expo-notifications", () => ({
  setNotificationHandler: () => undefined,
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  AndroidImportance: { HIGH: 4 },
  getPermissionsAsync: os.get,
  requestPermissionsAsync: os.request,
}));

type Sent = [name: string, params: Record<string, string | number>];
let log: Sent[] = [];
let props: [string, string][] = [];

const answered = (granted: boolean) => ({ granted, canAskAgain: false });
const unanswered = { granted: false, canAskAgain: true };

beforeEach(() => {
  log = [];
  props = [];
  os.get.mockReset();
  os.request.mockReset();
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: (name, value) => void props.push([name, value]),
  });
});
afterEach(() => configureAnalytics(undefined));

it.each([true, false])("이미 답한 기기(허용 %s)에서는 창도 이벤트도 없다", async (granted) => {
  os.get.mockResolvedValue(answered(granted));
  const { requestPushPermission } = await import("./push");
  await requestPushPermission("register");
  expect(os.request).not.toHaveBeenCalled();
  expect(log).toEqual([]);
});

it("처음 묻는 기기에서 거부하면 어디서 물었는지와 함께 남는다", async () => {
  os.get.mockResolvedValue(unanswered);
  os.request.mockResolvedValue(answered(false));
  const { requestPushPermission } = await import("./push");
  expect(await requestPushPermission("register")).toBe("denied");
  expect(log).toEqual([
    ["push_permission_result", { result: "denied", entry: "register", app_env: "dev" }],
  ]);
});

it("권한 창에서 답하면 사람에 붙는 푸시 권한도 바로 바꾼다", async () => {
  os.get.mockResolvedValue(unanswered);
  os.request.mockResolvedValue(answered(true));
  const { requestPushPermission } = await import("./push");
  await requestPushPermission("register");
  expect(props).toContainEqual(["push_allowed", "granted"]);
});
