import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { albumApi, petsApi } from "@pabom/core/api/endpoints";
import type { AlbumItem, AlbumSummary } from "@pabom/core/domain/album";
import { AlbumScreen } from "./album-screen";

const nav = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
  search: new URLSearchParams(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => nav.router,
  useParams: () => ({ petId: "p1" }),
  useSearchParams: () => nav.search,
  usePathname: () => "/pets/p1/album",
  notFound: () => {
    throw new Error("notFound");
  },
}));

const summary: AlbumSummary = {
  photoCount: 4,
  itemCount: 3,
  recent: [],
  kinds: [
    { code: "FEEDING", label: "급여", photoCount: 3, itemCount: 2 },
    { code: "SHEDDING", label: "탈피", photoCount: 1, itemCount: 1 },
  ],
};

const item = (id: string, kind: string, photos = 1): AlbumItem => ({
  id,
  recordId: id,
  handover: false,
  kind,
  kindLabel: kind === "FEEDING" ? "급여" : "탈피",
  date: "2026-12-01T09:00:00",
  memo: null,
  photos: Array.from({ length: photos }, (_, i) => ({
    id: `${id}-${i}`,
    url: `https://img.test/${id}-${i}.jpg`,
    width: null,
    height: null,
  })),
});

beforeEach(() => {
  nav.search = new URLSearchParams();
  nav.router.push.mockClear();
  nav.router.replace.mockClear();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(petsApi, "get").mockReturnValue(new Promise(() => undefined));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderScreen = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AlbumScreen />
    </QueryClientProvider>,
  );

it("종류 칩과 칸 수를 보여 주고, 칸을 누르면 그 기록부터 보는 ③으로 간다", async () => {
  vi.spyOn(albumApi, "summary").mockResolvedValue(summary);
  const list = vi.spyOn(albumApi, "list").mockResolvedValue({
    items: [item("r1", "FEEDING", 2), item("r2", "SHEDDING"), item("r3", "FEEDING")],
    nextCursor: null,
  });
  renderScreen();

  expect(await screen.findByText("기록 3개 · 사진 4장")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "전체", pressed: true })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "급여", pressed: false })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "탈피", pressed: false })).toBeInTheDocument();
  expect(list).toHaveBeenCalledWith(expect.objectContaining({ petId: "p1", kind: null }));

  const tiles = await screen.findAllByRole("button", { name: /사진.*보기/ });
  expect(tiles).toHaveLength(3);
  await userEvent.click(tiles[1]!);
  expect(nav.router.push).toHaveBeenCalledWith("/pets/p1/album/feed?item=r2");
});

it("칩을 고르면 주소의 종류만 바꾸고, 그 종류만 불러온다", async () => {
  vi.spyOn(albumApi, "summary").mockResolvedValue(summary);
  const list = vi
    .spyOn(albumApi, "list")
    .mockResolvedValue({ items: [item("r1", "FEEDING")], nextCursor: null });
  renderScreen();

  await userEvent.click(await screen.findByRole("button", { name: "급여" }));
  expect(nav.router.replace).toHaveBeenCalledWith("/pets/p1/album?kind=FEEDING", {
    scroll: false,
  });

  nav.search = new URLSearchParams("kind=FEEDING");
  list.mockClear();
  renderScreen();
  expect(await screen.findByText("급여 2개 · 사진 3장")).toBeInTheDocument();
  await waitFor(() =>
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ kind: "FEEDING" })),
  );
});

it("사진이 하나도 없으면 칸 수만 보이고 격자는 그리지 않는다 (디자인에 없는 안내 글은 두지 않는다)", async () => {
  vi.spyOn(albumApi, "summary").mockResolvedValue({
    photoCount: 0,
    itemCount: 0,
    recent: [],
    kinds: [],
  });
  vi.spyOn(albumApi, "list").mockResolvedValue({ items: [], nextCursor: null });
  renderScreen();
  expect(await screen.findByText("기록 0개 · 사진 0장")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /사진.*보기/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("main")).not.toBeInTheDocument();
});

it("고른 칩은 굵게(bold), 나머지는 보통(medium)으로 그린다 (Figma ②)", async () => {
  vi.spyOn(albumApi, "summary").mockResolvedValue(summary);
  vi.spyOn(albumApi, "list").mockResolvedValue({ items: [], nextCursor: null });
  renderScreen();
  expect(await screen.findByRole("button", { name: "급여", pressed: false })).toHaveClass(
    "font-medium",
  );
  expect(screen.getByRole("button", { name: "전체", pressed: true })).toHaveClass("font-bold");
});
