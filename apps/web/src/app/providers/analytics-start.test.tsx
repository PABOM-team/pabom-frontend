import { render } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/home" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ replace: () => undefined }),
}));
vi.mock("next/script", () => ({ default: () => null }));
// 서비스 워커 등록과 개발 도구는 이 테스트와 상관없다
vi.mock("@serwist/next/react", () => ({
  SerwistProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@tanstack/react-query-devtools", () => ({ ReactQueryDevtools: () => null }));

type Command = [command: string, name: unknown, params?: Record<string, unknown>];
const commands = () =>
  (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>) as Command);

const deploy = (measurementId: string | undefined, apiBaseUrl: string) => {
  vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", measurementId);
  vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", apiBaseUrl);
  vi.resetModules();
};

beforeEach(() => {
  delete window.dataLayer;
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("운영 배포는 불러오기만 해도 켜지고 디버그가 아니다", async () => {
  deploy("G-PROD", "https://api.pabom.app");
  await import("./analytics");
  expect(commands().map(([command]) => command)).toEqual(["js", "set", "config"]);
  const [, set, config] = commands();
  expect(set![1]).toMatchObject({ app_env: "prod" });
  expect(config![1]).toBe("G-PROD");
  expect(config![2]).not.toHaveProperty("debug_mode");
});

it("dev 배포는 개발자 트래픽으로 표시한다", async () => {
  deploy("G-DEV", "https://dev.api.pabom.app");
  await import("./analytics");
  const [, set, config] = commands();
  expect(set![1]).toMatchObject({ app_env: "dev" });
  expect(config![2]).toHaveProperty("debug_mode", true);
});

it("측정 ID 가 없는 배포는 아무것도 하지 않는다", async () => {
  deploy("", "https://api.pabom.app");
  await import("./analytics");
  expect(window.dataLayer).toBeUndefined();
});

it("어디서 왔는지는 사이트까지만 보낸다", async () => {
  vi.spyOn(document, "referrer", "get").mockReturnValue("https://www.naver.com/search?q=SECRET");
  deploy("G-PROD", "https://api.pabom.app");
  await import("./analytics");
  expect(commands()[1]![1]).toMatchObject({ page_referrer: "https://www.naver.com/" });
  expect(JSON.stringify(commands())).not.toContain("SECRET");
});

it("들어온 주소의 UTM 만 넘기고 나머지 값은 나가지 않는다", async () => {
  window.history.replaceState(
    null,
    "",
    "/home?utm_source=instagram&utm_campaign=spring&memo=SECRET1&utm_term=me@SECRET2.com",
  );
  deploy("G-PROD", "https://api.pabom.app");
  await import("./analytics");
  expect(commands()[2]![2]).toMatchObject({
    campaign_source: "instagram",
    campaign_name: "spring",
  });
  ["SECRET1", "SECRET2", "utm_"].forEach((leak) =>
    expect(JSON.stringify(commands())).not.toContain(leak),
  );
});

it("로그인 콜백으로 열려도 code·state 는 넘기지 않는다", async () => {
  window.history.replaceState(null, "", "/auth/callback/kakao?code=SECRET1&state=SECRET2");
  deploy("G-PROD", "https://api.pabom.app");
  await import("./analytics");
  expect(JSON.stringify(commands())).not.toContain("SECRET");
});

it("Providers 는 첫 화면의 이벤트보다 먼저 지금 화면을 알린다", async () => {
  deploy("G-PROD", "https://api.pabom.app");
  nav.pathname = "/welcome";
  const { Providers } = await import(".");
  const { track } = await import("@pabom/core/analytics/analytics");
  function First() {
    useEffect(() => track("welcome_view", {}), []);
    return null;
  }
  render(
    <Providers>
      <First />
    </Providers>,
  );
  const events = commands().filter(([command]) => command === "event");
  expect(events.map(([, name]) => name)).toEqual(["page_view", "welcome_view"]);
  expect(events[1]![2]).toMatchObject({ page_title: "welcome" });
});
