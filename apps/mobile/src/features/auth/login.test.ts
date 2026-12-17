import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OAuthLoginResult } from "@pabom/core/domain/user";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  socialToken: vi.fn(),
  LoginCancelled: class LoginCancelled extends Error {},
}));
vi.mock("expo-constants", () => ({ default: { expoConfig: { scheme: "pabom" } } }));
vi.mock("expo-linking", () => ({ parse: () => ({ queryParams: {} }) }));
vi.mock("expo-router", () => ({ router: { replace: mocks.replace } }));
vi.mock("@/shared/ui/toast", () => ({ toast: () => undefined }));
vi.mock("./social", () => ({
  LoginCancelled: mocks.LoginCancelled,
  socialToken: mocks.socialToken,
}));

type Sent = [name: string, params: Record<string, string | number>];
let log: Sent[] = [];
const sent = () =>
  log.map(([name, { method, result, reason }]) => ({ name, method, result, reason }));

const member: OAuthLoginResult = {
  accessToken: "access",
  expiresIn: 1800,
  isNewUser: false,
  user: { id: 1, nickname: "파봄", status: "ACTIVE" },
};
const signup: OAuthLoginResult = {
  signupToken: "signup",
  expiresIn: 600,
  isNewUser: true,
  user: { id: 2, status: "PENDING_TERMS" },
};

/** 앱을 새로 켜고 카카오 로그인을 시작한 상태. 시작 이벤트는 빼고 결과만 모은다 */
async function startLogin() {
  vi.resetModules();
  const { configureAnalytics } = await import("@pabom/core/analytics/analytics");
  const { loginAttempt } = await import("@pabom/core/analytics/login-attempt");
  const { authApi } = await import("@pabom/core/api/endpoints");
  const { configureSessionStorage } = await import("@pabom/core/api/session");
  configureSessionStorage({
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: () => undefined,
  });
  const login = await import("./login");
  loginAttempt.start("kakao");
  log = [];
  return { ...login, loginAttempt, authApi };
}

beforeEach(() => {
  log = [];
  mocks.replace.mockClear();
  mocks.socialToken.mockReset();
  vi.stubGlobal("sessionStorage", undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("브라우저 로그인", () => {
  it.each([
    ["기존 회원", member, "member"],
    ["새 회원", signup, "needs_agreement"],
  ] as const)("%s 이면 login", async (_, response, result) => {
    const { completeLogin, authApi } = await startLogin();
    vi.spyOn(authApi, "callback").mockResolvedValue(response);
    await completeLogin("kakao", { code: "C", state: "S" });
    expect(sent()).toEqual([{ name: "login", method: "kakao", result }]);
  });

  it.each([
    ["동의 화면에서 취소", { error: "access_denied" }, "cancelled"],
    ["백엔드 오류", { error: "SERVER", message: "문구" }, "error"],
    ["인가 코드 없음", {}, "cancelled"],
    ["state 없음", { code: "C" }, "no_state"],
    ["콜백 API 실패", { code: "C", state: "S" }, "error"],
  ])("%s 이면 login_fail", async (_, params, reason) => {
    const { completeLogin, authApi } = await startLogin();
    vi.spyOn(authApi, "callback").mockRejectedValue(new Error("실패"));
    await completeLogin("kakao", params);
    expect(sent()).toEqual([{ name: "login_fail", method: "kakao", reason }]);
  });

  it("인증 창이 먼저 닫혔다고 알리고 결과가 천천히 와도 성공 하나다 (Android)", async () => {
    vi.useFakeTimers();
    const { completeLogin, loginAttempt, authApi } = await startLogin();
    vi.spyOn(authApi, "callback").mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(member), 8000)),
    );
    loginAttempt.cancelSoon("kakao");
    const done = completeLogin("kakao", { code: "C", state: "S" });
    await vi.advanceTimersByTimeAsync(8000);
    await done;
    expect(sent()).toEqual([{ name: "login", method: "kakao", result: "member" }]);
  });

  it("버튼과 콜백 화면이 같은 결과를 둘 다 처리해도 login 은 하나다", async () => {
    const { completeLogin, authApi } = await startLogin();
    vi.spyOn(authApi, "callback")
      .mockResolvedValueOnce(member)
      .mockRejectedValue(new Error("이미 쓴 코드"));
    await Promise.all([
      completeLogin("kakao", { code: "C", state: "S" }),
      completeLogin("kakao", { code: "C", state: "S" }),
    ]);
    expect(sent()).toEqual([{ name: "login", method: "kakao", result: "member" }]);
  });

  it("먼저 실패한 쪽이 있어도 다른 쪽이 성공하면 login 하나다 (Android)", async () => {
    vi.useFakeTimers();
    const { completeLogin, authApi } = await startLogin();
    vi.spyOn(authApi, "callback")
      .mockImplementationOnce(
        () => new Promise((resolve) => setTimeout(() => resolve(member), 2000)),
      )
      .mockRejectedValue(new Error("이미 쓴 코드"));
    const both = Promise.all([
      completeLogin("kakao", { code: "C", state: "S" }),
      completeLogin("kakao", { code: "C", state: "S" }),
    ]);
    await vi.advanceTimersByTimeAsync(2000);
    await both;
    expect(sent()).toEqual([{ name: "login", method: "kakao", result: "member" }]);
  });

  it("code·state·회원 번호·닉네임은 나가지 않는다", async () => {
    const { completeLogin, authApi } = await startLogin();
    vi.spyOn(authApi, "callback").mockResolvedValue({
      ...member,
      user: { id: 987654, nickname: "비밀닉네임", status: "ACTIVE" },
    });
    await completeLogin("kakao", { code: "SECRETCODE", state: "SECRETSTATE" });
    ["987654", "비밀닉네임", "SECRET"].forEach((secret) =>
      expect(JSON.stringify(log)).not.toContain(secret),
    );
  });
});

describe("SDK 로그인", () => {
  it("성공하면 login", async () => {
    const { loginWithSdk, authApi } = await startLogin();
    mocks.socialToken.mockResolvedValue({ accessToken: "SECRET" });
    vi.spyOn(authApi, "tokenLogin").mockResolvedValue(signup);
    await loginWithSdk("kakao");
    expect(sent()).toEqual([{ name: "login", method: "kakao", result: "needs_agreement" }]);
    expect(JSON.stringify(log)).not.toContain("SECRET");
  });

  it("창을 닫으면 취소", async () => {
    const { loginWithSdk } = await startLogin();
    mocks.socialToken.mockRejectedValue(new mocks.LoginCancelled());
    await loginWithSdk("kakao");
    expect(sent()).toEqual([{ name: "login_fail", method: "kakao", reason: "cancelled" }]);
  });

  it("앞 로그인의 늦은 실패가 새로 시작한 로그인을 닫지 않는다", async () => {
    const { loginWithSdk, loginAttempt } = await startLogin();
    const late: { reject: (error: Error) => void } = { reject: () => undefined };
    mocks.socialToken.mockReturnValue(
      new Promise((_, reject) => {
        late.reject = reject;
      }),
    );
    const first = loginWithSdk("kakao");
    loginAttempt.start("google");
    late.reject(new mocks.LoginCancelled());
    await first;
    expect(sent().map(({ name }) => name)).toEqual(["login_start"]);
  });

  it("그 밖의 실패는 error", async () => {
    const { loginWithSdk } = await startLogin();
    mocks.socialToken.mockRejectedValue(new Error("SDK"));
    await loginWithSdk("kakao");
    expect(sent()).toEqual([{ name: "login_fail", method: "kakao", reason: "error" }]);
  });
});
