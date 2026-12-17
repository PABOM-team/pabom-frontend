import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics } from "@pabom/core/analytics/analytics";
import { loginAttempt } from "@pabom/core/analytics/login-attempt";
import { authApi } from "@pabom/core/api/endpoints";
import type { OAuthLoginResult } from "@pabom/core/domain/user";
import { LoginCallback } from "./login-callback";

const nav = vi.hoisted(() => ({
  provider: "kakao",
  search: new URLSearchParams(),
  router: { replace: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({ provider: nav.provider }),
  useRouter: () => nav.router,
  useSearchParams: () => nav.search,
  usePathname: () => `/auth/callback/${nav.provider}`,
}));

type Sent = [name: string, params: Record<string, string | number>];
let log: Sent[] = [];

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

/** 로그인을 시작한 뒤 콜백 주소로 돌아온 화면. 시작 이벤트는 빼고 결과만 모은다 */
async function arrive(
  search: string,
  callback: () => Promise<OAuthLoginResult>,
  provider = "kakao",
) {
  nav.provider = provider;
  nav.search = new URLSearchParams(search);
  vi.spyOn(authApi, "callback").mockImplementation(callback);
  loginAttempt.start("kakao");
  log = [];
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LoginCallback />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(nav.router.replace).toHaveBeenCalled());
  return log.map(([name, { method, result, reason }]) => ({ name, method, result, reason }));
}

const never = () => Promise.reject(new Error("부르면 안 된다"));

beforeEach(() => {
  sessionStorage.clear();
  nav.router.replace.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: () => undefined,
  });
});
afterEach(() => {
  configureAnalytics(undefined);
  vi.restoreAllMocks();
});

it("기존 회원이면 login(member)", async () => {
  expect(await arrive("code=C&state=S", () => Promise.resolve(member))).toEqual([
    { name: "login", method: "kakao", result: "member" },
  ]);
});

it("가입 토큰이 오면 login(needs_agreement)", async () => {
  expect(await arrive("code=C&state=S", () => Promise.resolve(signup))).toEqual([
    { name: "login", method: "kakao", result: "needs_agreement" },
  ]);
});

it.each([
  ["동의 화면에서 취소", "error=access_denied", "cancelled"],
  ["백엔드 오류", "error=SERVER&message=문구", "error"],
  ["인가 코드 없음", "", "cancelled"],
  ["state 없음", "code=C", "no_state"],
  ["콜백 API 실패", "code=C&state=S", "error"],
])("%s → login_fail", async (_, search, reason) => {
  expect(await arrive(search, never)).toEqual([{ name: "login_fail", method: "kakao", reason }]);
});

it("모르는 provider 면 보내지 않는다", async () => {
  expect(await arrive("code=C&state=S", never, "naver")).toEqual([]);
});
