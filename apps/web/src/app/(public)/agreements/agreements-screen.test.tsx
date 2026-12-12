import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics } from "@pabom/core/analytics/analytics";
import { meApi } from "@pabom/core/api/endpoints";
import { clearSession, setSignupSession, setStoredAccount } from "@pabom/core/api/session";
import { AgreementsScreen } from "./agreements-screen";

const nav = vi.hoisted(() => ({ router: { replace: vi.fn() }, search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => nav.router,
  usePathname: () => "/agreements",
  useSearchParams: () => new URLSearchParams(nav.search),
}));

type Sent = [name: string, params: Record<string, string | number>];
let log: Sent[] = [];

beforeEach(() => {
  sessionStorage.clear();
  nav.router.replace.mockClear();
  nav.search = "";
  log = [];
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
    userProperty: () => undefined,
  });
  setSignupSession("signup-token", 600);
});
afterEach(() => {
  configureAnalytics(undefined);
  clearSession();
  vi.restoreAllMocks();
});

async function agree() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AgreementsScreen />
    </QueryClientProvider>,
  );
  await userEvent.click(screen.getByText("전체 동의"));
  await userEvent.click(screen.getByRole("button", { name: /시작하기/ }));
}

const joined = {
  accessToken: "access",
  expiresIn: 1800,
  user: { id: 987654, nickname: "비밀닉네임", status: "ACTIVE" as const },
};

it("가입을 마치면 sign_up 하나, 회원 번호와 닉네임은 없다", async () => {
  setStoredAccount({ id: 987654, nickname: "비밀닉네임", provider: "google" });
  vi.spyOn(meApi, "agree").mockResolvedValue(joined);
  await agree();
  await waitFor(() => expect(log).toEqual([["sign_up", { method: "google", app_env: "dev" }]]));
});

it("로그인 방식을 모르면 unknown 으로라도 남긴다", async () => {
  vi.spyOn(meApi, "agree").mockResolvedValue(joined);
  await agree();
  await waitFor(() => expect(log).toEqual([["sign_up", { method: "unknown", app_env: "dev" }]]));
});

it("동의 저장에 실패하면 보내지 않는다", async () => {
  const send = vi.spyOn(meApi, "agree").mockRejectedValue(new Error("실패"));
  await agree();
  await waitFor(() => expect(send).toHaveBeenCalled());
  expect(log).toEqual([]);
});

it("인계 카드를 받고 가입했으면 그 카드로, 다른 주소면 개체 등록으로 간다", async () => {
  vi.spyOn(meApi, "agree").mockResolvedValue(joined);
  nav.search = `next=${encodeURIComponent("/h/Ab3_xY-9kLmN/accept")}`;
  await agree();
  await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/h/Ab3_xY-9kLmN/accept"));
  cleanup();
  nav.router.replace.mockClear();
  nav.search = "next=/settings";
  setSignupSession("signup-token", 600);
  await agree();
  await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/pets/new?onboarding=1"));
});
