import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HTTPError } from "ky";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics } from "@pabom/core/analytics/analytics";
import { loginAttempt } from "@pabom/core/analytics/login-attempt";
import { authApi, meApi } from "@pabom/core/api/endpoints";
import { WelcomeScreen } from "./welcome-screen";

const nav = vi.hoisted(() => ({ router: { replace: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => nav.router,
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/welcome",
}));

type Sent = [name: string, params: Record<string, string | number>];
let log: Sent[] = [];
const names = () => log.map(([name]) => name);

const httpError = (status: number) =>
  new HTTPError(
    new Response(null, { status }),
    new Request("https://x.test/users/me"),
    {} as never,
  );

/** 첫 화면을 열고 내 정보 요청이 끝날 때까지 기다린다 */
async function open(me: () => Promise<never>) {
  const get = vi.spyOn(meApi, "get").mockImplementation(me);
  const client = new QueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <WelcomeScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(get).toHaveBeenCalled());
  await act(async () => undefined);
  return view;
}

const loggedOut = () => Promise.reject(httpError(401));

beforeEach(() => {
  sessionStorage.clear();
  log = [];
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: () => undefined,
  });
  // 앞 테스트에서 열린 시도를 닫아 둔다
  loginAttempt.abandon();
  log = [];
});
afterEach(() => {
  configureAnalytics(undefined);
  vi.restoreAllMocks();
});

it("로그인 안 됨(401)이 확정되면 welcome_view 하나", async () => {
  await open(loggedOut);
  await waitFor(() => expect(names()).toEqual(["welcome_view"]));
});

it.each([
  ["서버 오류", () => Promise.reject(httpError(500))],
  ["연결 끊김", () => Promise.reject(new TypeError("Failed to fetch"))],
  ["불러오는 중", () => new Promise<never>(() => undefined)],
])("%s 이면 보내지 않는다", async (_, me) => {
  await open(me);
  expect(names()).toEqual([]);
});

it("열린 시도를 두고 다시 오면 취소로 남기고 welcome_view", async () => {
  loginAttempt.start("google");
  log = [];
  await open(loggedOut);
  await waitFor(() => expect(names()).toEqual(["login_fail", "welcome_view"]));
  expect(log[0]![1]).toMatchObject({ method: "google", reason: "cancelled" });
});

it("내 정보를 다시 불러와 또 401 이어도 welcome_view 는 하나다", async () => {
  // 두 번째는 천천히 실패해, 그사이 '불러오는 중'이 화면에 그려진다
  const slowly = () =>
    new Promise<never>((_, reject) => setTimeout(() => reject(httpError(401)), 30));
  vi.spyOn(meApi, "get").mockImplementationOnce(loggedOut).mockImplementation(slowly);
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <WelcomeScreen />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(names()).toEqual(["welcome_view"]));
  const again = client.refetchQueries();
  const settle = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
  await settle(10);
  await again;
  await settle(30);
  expect(meApi.get).toHaveBeenCalledTimes(2);
  expect(names()).toEqual(["welcome_view"]);
});

it("카카오 버튼을 누르면 login_start", async () => {
  vi.spyOn(authApi, "loginUrl").mockReturnValue(new Promise(() => undefined));
  await open(loggedOut);
  await userEvent.click(screen.getByRole("button", { name: /카카오로 시작하기/ }));
  expect(log.at(-1)).toEqual(["login_start", { method: "kakao", app_env: "dev" }]);
});

it("내 정보가 늦게 와도 방금 누른 로그인을 취소로 보지 않는다", async () => {
  const late: { reject: (error: unknown) => void } = { reject: () => undefined };
  vi.spyOn(authApi, "loginUrl").mockReturnValue(new Promise(() => undefined));
  await open(() => new Promise<never>((_, reject) => void (late.reject = reject)));
  await userEvent.click(screen.getByRole("button", { name: /카카오로 시작하기/ }));
  await act(async () => late.reject(httpError(401)));
  await waitFor(() => expect(names()).toContain("welcome_view"));
  expect(names()).not.toContain("login_fail");
});

it("로그인 주소를 못 받으면 login_fail(error)", async () => {
  vi.spyOn(authApi, "loginUrl").mockRejectedValue(new TypeError("Failed to fetch"));
  await open(loggedOut);
  await userEvent.click(screen.getByRole("button", { name: /카카오로 시작하기/ }));
  await waitFor(() =>
    expect(log.at(-1)).toEqual([
      "login_fail",
      { method: "kakao", reason: "error", app_env: "dev" },
    ]),
  );
});

it("앱 안 브라우저라 안내만 뜬 구글은 시작으로 세지 않는다", async () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 KAKAOTALK 11.0");
  await open(loggedOut);
  await userEvent.click(screen.getByRole("button", { name: /Google/ }));
  expect(names()).toEqual(["welcome_view"]);
});

it("카카오에서 뒤로 와 페이지가 되살아나면 취소로 남는다", async () => {
  vi.spyOn(authApi, "loginUrl").mockReturnValue(new Promise(() => undefined));
  await open(loggedOut);
  await userEvent.click(screen.getByRole("button", { name: /카카오로 시작하기/ }));
  act(() => {
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  });
  expect(log.at(-1)).toEqual([
    "login_fail",
    { method: "kakao", reason: "cancelled", app_env: "dev" },
  ]);
});

it("새로 연 페이지의 pageshow 는 취소가 아니다", async () => {
  vi.spyOn(authApi, "loginUrl").mockReturnValue(new Promise(() => undefined));
  await open(loggedOut);
  await userEvent.click(screen.getByRole("button", { name: /카카오로 시작하기/ }));
  act(() => {
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: false }));
  });
  expect(names().at(-1)).toBe("login_start");
});
