import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureAnalytics } from "@pabom/core/analytics/analytics";
import { meApi, petsApi } from "@pabom/core/api/endpoints";
import { WithdrawScreen } from "./withdraw-screen";

const nav = vi.hoisted(() => ({ router: { replace: vi.fn(), back: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => nav.router,
  usePathname: () => "/settings/withdraw",
}));

const reset = vi.fn();

beforeEach(() => {
  reset.mockClear();
  nav.router.replace.mockClear();
  configureAnalytics({
    event: () => undefined,
    screen: () => undefined,
    reset,
    userProperty: () => undefined,
  });
  vi.spyOn(meApi, "get").mockReturnValue(new Promise(() => undefined));
  vi.spyOn(petsApi, "list").mockReturnValue(new Promise(() => undefined));
});
afterEach(() => {
  configureAnalytics(undefined);
  vi.restoreAllMocks();
});

async function withdraw() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <WithdrawScreen />
    </QueryClientProvider>,
  );
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button", { name: /탈퇴/ }));
  const dialog = await screen.findByRole("alertdialog").catch(() => screen.findByRole("dialog"));
  const confirm = Array.from(dialog.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("탈퇴"),
  );
  await userEvent.click(confirm!);
}

it("탈퇴하면 기기 식별값을 새로 만든다", async () => {
  vi.spyOn(meApi, "withdraw").mockResolvedValue(undefined);
  await withdraw();
  await waitFor(() => expect(nav.router.replace).toHaveBeenCalledWith("/welcome"));
  expect(reset).toHaveBeenCalledOnce();
});

it("탈퇴에 실패하면 그대로 둔다", async () => {
  const send = vi.spyOn(meApi, "withdraw").mockRejectedValue(new Error("실패"));
  await withdraw();
  await waitFor(() => expect(send).toHaveBeenCalled());
  expect(reset).not.toHaveBeenCalled();
});
