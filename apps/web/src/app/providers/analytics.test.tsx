import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics, track } from "@pabom/core/analytics/analytics";
import { loginAttempt } from "@pabom/core/analytics/login-attempt";
import { RESET_KEY } from "@/shared/lib/gtag";
import { Analytics, startAnalytics } from "./analytics";

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));
// next/script 는 테스트 환경에서 외부 스크립트를 실제로 붙이므로, 붙일 주소만 보이게 한다
vi.mock("next/script", () => ({
  default: ({ src }: { src: string }) => <i data-testid="gtag" data-src={src} />,
}));

const ID = "G-TEST";
const at = (pathname: string) => {
  nav.pathname = pathname;
  return <Analytics measurementId={ID} />;
};
const commands = () =>
  (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>));

beforeEach(() => {
  delete window.dataLayer;
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});
afterEach(() => {
  configureAnalytics(undefined);
  vi.restoreAllMocks();
});

it("측정 ID 가 없으면 스크립트도 dataLayer 도 없다", () => {
  startAnalytics("");
  nav.pathname = "/home";
  render(<Analytics measurementId="" />);
  track("welcome_view", {});
  expect(screen.queryByTestId("gtag")).toBeNull();
  expect(window.dataLayer).toBeUndefined();
});

it("콜백 화면에서는 스크립트를 부르지 않고 다음 화면에서 부른다", () => {
  startAnalytics(ID);
  const { rerender } = render(at("/auth/callback/kakao"));
  expect(screen.queryByTestId("gtag")).toBeNull();
  rerender(at("/home"));
  expect(screen.getByTestId("gtag").dataset.src).toBe(
    "https://www.googletagmanager.com/gtag/js?id=G-TEST",
  );
});

it("화면이 바뀌면 page_view 를 보낸다", () => {
  startAnalytics(ID);
  const { rerender } = render(at("/home"));
  rerender(at("/pets/1"));
  const views = commands().filter(([, name]) => name === "page_view");
  expect(views.map(([, , page]) => (page as { page_title: string }).page_title)).toEqual([
    "home",
    "pet_detail",
  ]);
});

it("콜백 주소의 code·state 와 개체 ID 가 dataLayer 어디에도 없다", () => {
  window.history.replaceState(null, "", "/auth/callback/kakao?code=SECRET1&state=SECRET2");
  startAnalytics(ID);
  const { rerender } = render(at("/auth/callback/kakao"));
  loginAttempt.start("kakao");
  loginAttempt.success("kakao", "member");
  rerender(at("/pets/98765"));
  const dump = JSON.stringify(commands());
  ["SECRET1", "SECRET2", "98765", "code=", "state="].forEach((leak) =>
    expect(dump).not.toContain(leak),
  );
  expect(commands().map(([, name]) => name)).toContain("login");
});

it("API 주소가 운영이 아니면 개발자 트래픽으로 표시한다", () => {
  startAnalytics(ID);
  const config = commands().find(([command]) => command === "config");
  expect(config?.[2]).toHaveProperty("debug_mode", true);
});

it("지우라는 표시가 있으면 켤 때 GA 쿠키를 지우고 표시를 없앤다", () => {
  document.cookie = "_ga=old; Path=/";
  localStorage.setItem(RESET_KEY, "1");
  startAnalytics(ID);
  expect(document.cookie).not.toContain("_ga=old");
  expect(localStorage.getItem(RESET_KEY)).toBeNull();
});

it("표시가 없으면 GA 쿠키를 그대로 둔다", () => {
  document.cookie = "_ga=keep; Path=/";
  startAnalytics(ID);
  expect(document.cookie).toContain("_ga=keep");
  document.cookie = "_ga=; Max-Age=0; Path=/";
});

it.each([
  ["dataLayer 가 배열이 아님", { value: {}, configurable: true, writable: true }],
  ["dataLayer 가 고정된 배열", { value: Object.freeze([]), configurable: true, writable: true }],
  [
    "dataLayer 를 undefined 로 고정",
    { get: () => undefined, set: () => undefined, configurable: true },
  ],
])("차단기가 만든 환경(%s)에서도 앱은 뜨고 스크립트는 부르지 않는다", (_, descriptor) => {
  Object.defineProperty(window, "dataLayer", descriptor);
  expect(() => startAnalytics(ID)).not.toThrow();
  expect(() => track("welcome_view", {})).not.toThrow();
  render(at("/home"));
  expect(screen.queryByTestId("gtag")).toBeNull();
});

it("localStorage 읽기가 막혀 있어도 켜진다", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("denied");
  });
  expect(() => startAnalytics(ID)).not.toThrow();
  expect(commands().map(([command]) => command)).toContain("config");
});

it("탈퇴 표시가 있는데 쿠키를 지우지 못하면 켜지 않는다", () => {
  localStorage.setItem(RESET_KEY, "1");
  vi.spyOn(document, "cookie", "get").mockImplementation(() => {
    throw new Error("denied");
  });
  expect(() => startAnalytics(ID)).not.toThrow();
  expect(window.dataLayer).toBeUndefined();
  expect(localStorage.getItem(RESET_KEY)).toBe("1");
});

it("localStorage 가 막혀 있어도 켜진다", () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new Error("denied");
  });
  expect(() => startAnalytics(ID)).not.toThrow();
  track("welcome_view", {});
  expect(commands().map(([, name]) => name)).toContain("welcome_view");
});
