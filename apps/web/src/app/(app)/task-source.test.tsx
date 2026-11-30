import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { petsApi, recordsApi, speciesApi, todayApi } from "@pabom/core/api/endpoints";
import { HomeScreen } from "./(tabs)/home/home-screen";
import { PetDetailScreen } from "./pets/[petId]/pet-detail-screen";

const actions = vi.hoisted(() => ({ use: vi.fn() }));
vi.mock("@/features/task-actions", () => ({ useTaskActions: actions.use }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined, back: () => undefined }),
  useParams: () => ({ petId: "1" }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/home",
}));

const pending = () => new Promise<never>(() => undefined);

beforeEach(() => {
  actions.use.mockReset().mockReturnValue({
    check: () => undefined,
    openMenu: () => undefined,
    menuFor: () => [],
    openBasis: () => undefined,
    checkingId: null,
    sheets: null,
  });
  vi.spyOn(petsApi, "list").mockImplementation(pending);
  vi.spyOn(petsApi, "get").mockImplementation(pending);
  vi.spyOn(recordsApi, "list").mockImplementation(pending);
  vi.spyOn(todayApi, "get").mockImplementation(pending);
  vi.spyOn(speciesApi, "list").mockImplementation(pending);
});
afterEach(() => vi.restoreAllMocks());

const open = (screen: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{screen}</QueryClientProvider>);

// 두 화면이 같은 훅을 쓰므로, 어디서 완료했는지는 이 값으로만 갈린다
it("홈의 할 일은 home 으로 센다", () => {
  open(<HomeScreen />);
  expect(actions.use).toHaveBeenCalledWith(expect.objectContaining({ source: "home" }));
});

it("개체 상세의 할 일은 pet_detail 로 센다", () => {
  open(<PetDetailScreen />);
  expect(actions.use).toHaveBeenCalledWith(expect.objectContaining({ source: "pet_detail" }));
});
