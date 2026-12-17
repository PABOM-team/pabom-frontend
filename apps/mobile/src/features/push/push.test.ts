import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics } from "@pabom/core/analytics/analytics";

const os = vi.hoisted(() => ({
  get: vi.fn(),
  request: vi.fn(),
  /** addPushTokenListener 로 단 리스너들. iOS 처럼 기기 토큰을 받을 때마다 부른다 */
  tokenListeners: new Set<(token: { type: string; data: string }) => void>(),
  deviceToken: vi.fn(),
  expoToken: vi.fn(),
  register: vi.fn(),
}));
vi.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { eas: { projectId: "p" } } } },
}));
vi.mock("expo-secure-store", () => ({
  setItemAsync: async () => undefined,
  getItemAsync: async () => null,
  deleteItemAsync: async () => undefined,
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" }, Linking: {} }));
vi.mock("@pabom/core/api/endpoints", () => ({ pushTokensApi: { register: os.register } }));
vi.mock("expo-notifications", () => ({
  setNotificationHandler: () => undefined,
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  AndroidImportance: { HIGH: 4 },
  getPermissionsAsync: os.get,
  requestPermissionsAsync: os.request,
  getDevicePushTokenAsync: os.deviceToken,
  getExpoPushTokenAsync: os.expoToken,
  addPushTokenListener: (listener: (token: { type: string; data: string }) => void) => {
    os.tokenListeners.add(listener);
    return { remove: () => os.tokenListeners.delete(listener) };
  },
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

const DEVICE = { type: "ios", data: "apns-1" };
const emitToken = (token: { type: string; data: string }) =>
  [...os.tokenListeners].forEach((listener) => listener(token));
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

/** iOS 처럼: 기기 토큰을 받을 때마다 토큰 이벤트도 보낸다. Expo 토큰은 기기 토큰을 안 주면 직접 받는다 */
const actLikeIos = () => {
  os.deviceToken.mockImplementation(async () => {
    setTimeout(() => emitToken(DEVICE), 0);
    return DEVICE;
  });
  os.expoToken.mockImplementation(async (options?: { devicePushToken?: unknown }) => {
    if (!options?.devicePushToken) await os.deviceToken();
    return { type: "expo", data: "ExponentPushToken[abc]" };
  });
  os.register.mockResolvedValue(undefined);
};

const startPush = async () => {
  vi.resetModules();
  os.tokenListeners.clear();
  os.deviceToken.mockReset();
  os.expoToken.mockReset();
  os.register.mockReset();
  os.get.mockResolvedValue(answered(true));
  actLikeIos();
  return import("./push");
};

it("토큰을 받을 때 온 토큰 이벤트로 다시 등록하며 끝없이 돌지 않는다 (실기기 PUT /push-tokens 폭주)", async () => {
  const { syncPushToken, watchPushToken } = await startPush();
  const watching = watchPushToken();
  await syncPushToken();
  await settle();
  watching.remove();
  expect(os.register).toHaveBeenCalledTimes(1);
});

it("토큰이 바뀌었다는 이벤트가 오면 새 토큰으로 다시 등록한다", async () => {
  const { syncPushToken, watchPushToken } = await startPush();
  const watching = watchPushToken();
  await syncPushToken();
  await settle();
  os.expoToken.mockResolvedValue({ type: "expo", data: "ExponentPushToken[new]" });
  emitToken({ type: "ios", data: "apns-2" });
  await settle();
  watching.remove();
  expect(os.register).toHaveBeenCalledTimes(2);
  expect(os.register).toHaveBeenLastCalledWith(
    expect.objectContaining({ token: "ExponentPushToken[new]" }),
  );
});

it("앱 시작과 권한 허용이 겹쳐 동시에 불려도 차례로 한 번씩만 보낸다", async () => {
  const { syncPushToken, watchPushToken } = await startPush();
  const watching = watchPushToken();
  await Promise.all([syncPushToken(), syncPushToken()]);
  await settle();
  watching.remove();
  expect(os.register).toHaveBeenCalledTimes(2);
});
