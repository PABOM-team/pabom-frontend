import { describe, expect, it } from "vitest";
import { successEnvelope } from "./envelope";
import {
  backendAlbumPageSchema,
  backendAlbumSummarySchema,
  toAlbumItem,
  toAlbumSummary,
} from "./album";

/** 스웨거 GET /pets/{petId}/photos 예시 그대로 */
const recordPage = {
  resultType: "SUCCESS",
  success: {
    data: {
      items: [
        {
          itemType: "RECORD",
          recordId: 905,
          date: "2026-12-05T09:00:00+09:00",
          kind: "FEED",
          kindLabel: "급여",
          memo: null,
          photos: [
            { photoId: 302, url: "https://example.com/b", width: 1600, height: 1200, order: 1 },
            { photoId: 301, url: "https://example.com/a", width: null, height: null, order: 0 },
          ],
        },
        {
          itemType: "HANDOVER",
          recordId: null,
          date: "2026-12-04T09:00:00+09:00",
          kind: "HANDOVER",
          kindLabel: "인계받은 사진",
          memo: "  ",
          photos: [{ photoId: 303, url: "https://example.com/c", width: 1, height: 1, order: 0 }],
          itemId: -303,
        },
      ],
      nextCursor: null,
    },
  },
  error: null,
  meta: { timestamp: "2026-12-05T00:00:00", path: "/api/v1/pets/12/photos" },
};

/** 스웨거 GET /pets/{petId}/photos/summary 예시에 종류를 더한 것 */
const summary = {
  resultType: "SUCCESS",
  success: {
    data: {
      totalPhotoCount: 13,
      totalItemCount: 9,
      recent: [{ photoId: 301, url: "https://example.com/a", itemId: 905 }],
      kinds: [
        { kind: "FEED", label: "급여", photoCount: 2, itemCount: 2 },
        { kind: "MEMO", label: "메모", photoCount: 8, itemCount: 6 },
        { kind: "SHED", label: "탈피", photoCount: 0, itemCount: 0 },
        { kind: "WEIGHT", label: "체중", photoCount: 3, itemCount: 1 },
      ],
    },
  },
  error: null,
  meta: { timestamp: "2026-12-05T00:00:00", path: "/api/v1/pets/12/photos/summary" },
};

describe("사진첩 목록", () => {
  const page = successEnvelope(backendAlbumPageSchema).parse(recordPage);

  it("기록 사진은 기록 ID 로 칸 ID 를 채우고, 사진은 order 순으로 놓는다", () => {
    const item = toAlbumItem(page.items[0]!);
    expect(item).toMatchObject({ id: "905", recordId: "905", handover: false, memo: null });
    expect(item.photos.map((p) => p.id)).toEqual(["301", "302"]);
    expect(item.photos[0]).toEqual({
      id: "301",
      url: "https://example.com/a",
      width: null,
      height: null,
    });
  });

  it("인계받은 사진은 itemId 를 쓰고 기록으로 이어지지 않는다. 빈 메모는 없는 것으로 본다", () => {
    expect(toAlbumItem(page.items[1]!)).toMatchObject({
      id: "-303",
      recordId: null,
      handover: true,
      kind: "HANDOVER",
      memo: null,
    });
  });
});

describe("사진첩 요약", () => {
  it("사진이 있는 종류만 사진이 많은 순으로", () => {
    const result = toAlbumSummary(successEnvelope(backendAlbumSummarySchema).parse(summary));
    expect(result.photoCount).toBe(13);
    expect(result.itemCount).toBe(9);
    expect(result.recent).toEqual([{ id: "301", url: "https://example.com/a", itemId: "905" }]);
    expect(result.kinds.map((k) => k.code)).toEqual(["MEMO", "WEIGHT", "FEED"]);
  });

  it("사진이 없으면 빈 목록", () => {
    const empty = { totalPhotoCount: 0, totalItemCount: 0, recent: [], kinds: [] };
    expect(toAlbumSummary(backendAlbumSummarySchema.parse(empty))).toEqual({
      photoCount: 0,
      itemCount: 0,
      recent: [],
      kinds: [],
    });
  });
});
