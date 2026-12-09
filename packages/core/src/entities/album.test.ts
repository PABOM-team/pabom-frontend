import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys";
import type { AlbumItem, AlbumSummary } from "../domain/album";
import {
  albumCaptionLine,
  albumChips,
  albumCountLine,
  albumDateLabel,
  albumFeedTitle,
  albumItemsOf,
  albumKindOf,
  albumMosaic,
  refreshAlbumPhotos,
} from "./album";

const summary: AlbumSummary = {
  photoCount: 13,
  itemCount: 9,
  recent: ["1", "2", "3", "4", "5"].map((id) => ({ id, url: `u${id}`, itemId: `r${id}` })),
  kinds: [
    { code: "MEMO", label: "메모", photoCount: 8, itemCount: 6 },
    { code: "HANDOVER", label: "인계받은 사진", photoCount: 1, itemCount: 1 },
  ],
};

const item = (id: string, over: Partial<AlbumItem> = {}): AlbumItem => ({
  id,
  recordId: id,
  handover: false,
  kind: "MEMO",
  kindLabel: "메모",
  date: "2026-10-05T21:10:00+09:00",
  memo: null,
  photos: [],
  ...over,
});

describe("사진첩 표시", () => {
  it("칩은 전체 다음에 종류 순서 그대로", () => {
    expect(albumChips(summary).map((c) => c.label)).toEqual(["전체", "메모", "인계받은 사진"]);
    expect(albumChips(undefined)).toEqual([{ code: null, label: "전체" }]);
  });

  it("개수 줄: 전체는 기록, 종류를 고르면 그 종류 이름", () => {
    expect(albumCountLine(summary, undefined)).toBe("기록 9개 · 사진 13장");
    expect(albumCountLine(summary, albumKindOf(summary, "MEMO"))).toBe("메모 6개 · 사진 8장");
    expect(albumKindOf(summary, null)).toBeUndefined();
  });

  it("스크롤해서 보기 제목", () => {
    expect(albumFeedTitle(null)).toBe("전체 사진");
    expect(albumFeedTitle("메모")).toBe("메모 사진");
    expect(albumFeedTitle("인계받은 사진")).toBe("인계받은 사진");
  });

  it("날짜와 크게 보기 아래 글", () => {
    expect(albumDateLabel("2026-10-05T21:10:00+09:00")).toBe("10월 5일 (월)");
    expect(albumCaptionLine("콩이", item("1"))).toBe("콩이 · 메모 · 10월 5일 (월)");
  });

  it("모자이크: 큰 사진 1 + 작은 사진 4, 마지막 칸에 나머지 수", () => {
    const mosaic = albumMosaic(summary);
    expect(mosaic.main?.id).toBe("1");
    expect(mosaic.rest.map((p) => p.id)).toEqual(["2", "3", "4", "5"]);
    expect(mosaic.more).toBe(8);
    expect(
      albumMosaic({ ...summary, photoCount: 2, recent: summary.recent.slice(0, 2) }).more,
    ).toBe(0);
  });

  it("두 쪽에 걸쳐 온 같은 칸은 한 번만", () => {
    const pages = [{ items: [item("1"), item("2")] }, { items: [item("2"), item("3")] }];
    expect(albumItemsOf(pages).map((i) => i.id)).toEqual(["1", "2", "3"]);
  });
});

describe("refreshAlbumPhotos", () => {
  it("사진이 연달아 깨져도 10초에 한 번만 그 개체 사진첩을 다시 부른다", () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    expect(refreshAlbumPhotos(queryClient, "12", 1_000_000)).toBe(true);
    expect(refreshAlbumPhotos(queryClient, "12", 1_005_000)).toBe(false);
    expect(refreshAlbumPhotos(queryClient, "13", 1_005_000)).toBe(true);
    expect(refreshAlbumPhotos(queryClient, "12", 1_011_000)).toBe(true);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.albumOf("12") });
    expect(invalidate).toHaveBeenCalledTimes(3);
  });
});
