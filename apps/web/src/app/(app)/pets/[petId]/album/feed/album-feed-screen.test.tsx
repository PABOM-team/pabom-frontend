import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { albumApi, petsApi } from "@pabom/core/api/endpoints";
import type { AlbumItem, AlbumSummary } from "@pabom/core/domain/album";
import { AlbumFeedScreen } from "./album-feed-screen";

const nav = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
  search: new URLSearchParams(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => nav.router,
  useParams: () => ({ petId: "p1" }),
  useSearchParams: () => nav.search,
  usePathname: () => "/pets/p1/album/feed",
  notFound: () => {
    throw new Error("notFound");
  },
}));

const summary: AlbumSummary = {
  photoCount: 5,
  itemCount: 4,
  recent: [],
  kinds: [
    { code: "FEEDING", label: "급여", photoCount: 3, itemCount: 2 },
    { code: "SHEDDING", label: "탈피", photoCount: 2, itemCount: 2 },
  ],
};

const item = (id: string, kind: string, memo: string | null = null): AlbumItem => ({
  id,
  recordId: id,
  handover: false,
  kind,
  kindLabel: kind === "FEEDING" ? "급여" : "탈피",
  date: "2026-12-07T09:00:00",
  memo,
  photos: [{ id: `${id}-0`, url: `https://img.test/${id}.jpg`, width: null, height: null }],
});

beforeEach(() => {
  vi.spyOn(petsApi, "get").mockReturnValue(new Promise(() => undefined));
  vi.spyOn(albumApi, "summary").mockResolvedValue(summary);
});
afterEach(() => vi.restoreAllMocks());

const renderScreen = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AlbumFeedScreen />
    </QueryClientProvider>,
  );

it("누른 칸이 다음 쪽에 있으면 더 불러와서 그 칸의 순서부터 센다", async () => {
  nav.search = new URLSearchParams("item=r4");
  const list = vi
    .spyOn(albumApi, "list")
    .mockImplementation(({ cursor }) =>
      Promise.resolve(
        cursor
          ? {
              items: [item("r3", "FEEDING"), item("r4", "SHEDDING", "다 벗었어요")],
              nextCursor: null,
            }
          : { items: [item("r1", "FEEDING"), item("r2", "SHEDDING")], nextCursor: "c1" },
      ),
    );
  renderScreen();

  expect(await screen.findByText("4 / 4")).toBeInTheDocument();
  expect(list).toHaveBeenCalledTimes(2);
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: "c1" }));
  expect(screen.getByText("전체 사진")).toBeInTheDocument();
  // '전체'로 보면 카드마다 종류 이름이 붙는다 (③-2)
  expect(screen.getAllByText("탈피")).toHaveLength(2);
  expect(screen.getByText("다 벗었어요")).toBeInTheDocument();
});

it("한 종류로 보면 제목에 종류를 두고, 그 종류의 칸 수로 센다", async () => {
  nav.search = new URLSearchParams("kind=FEEDING&item=r3");
  vi.spyOn(albumApi, "list").mockResolvedValue({
    items: [item("r1", "FEEDING"), item("r3", "FEEDING")],
    nextCursor: null,
  });
  renderScreen();

  expect(await screen.findByText("2 / 2")).toBeInTheDocument();
  expect(screen.getByText("급여 사진")).toBeInTheDocument();
  // 카드에는 종류 이름 없이 날짜만 (③)
  expect(screen.queryAllByText("급여")).toHaveLength(0);
});
