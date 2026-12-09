import { z } from "zod";

/**
 * 사진첩 (backend PR #83 · 스웨거 Pet 태그 photos·photosSummary).
 * 기록에 붙인 사진을 모아 본다. 새로 올리는 곳은 없고, 기록 한 건(또는 인계받은 사진 묶음)이 사진첩 한 칸이다.
 * 사진 주소는 10분 동안만 쓸 수 있는 Presigned URL 이라 오래 들고 있지 않는다 (entities/album.ts)
 */

const id = z.number().int();
/** 백엔드 시각은 +09:00 오프셋이 붙어 온다 */
const dateTime = z.iso.datetime({ offset: true, local: true });

/** 사진첩 한 칸의 사진 (Photo) */
export const backendAlbumPhotoSchema = z.object({
  photoId: id,
  url: z.string(),
  width: z.number().int().nullish(),
  height: z.number().int().nullish(),
  order: z.number().int().nullish(),
});

/**
 * GET /pets/{petId}/photos 한 칸 (Item). 기록 사진은 RECORD, 인계받은 사진은 HANDOVER(recordId 없음).
 * 스웨거 예시에서 기록 사진은 itemId 가 빠져 있어 recordId 로 채운다 [백엔드 확인 필요]
 */
export const backendAlbumItemSchema = z.object({
  itemType: z.string(),
  recordId: id.nullish(),
  itemId: id.nullish(),
  date: dateTime,
  /** 관리 항목 코드(MEMO·FEED…) 또는 HANDOVER */
  kind: z.string(),
  kindLabel: z.string(),
  memo: z.string().nullish(),
  photos: z.array(backendAlbumPhotoSchema).default([]),
});
export type BackendAlbumItem = z.infer<typeof backendAlbumItemSchema>;

/** GET /pets/{petId}/photos (PetPhotosResponse). 사진 시각·항목 ID 내림차순 커서 */
export const backendAlbumPageSchema = z.object({
  items: z.array(backendAlbumItemSchema),
  nextCursor: z.string().nullish(),
});

/** GET /pets/{petId}/photos/summary (Summary). 최근 사진 최대 5장과 관리 항목별 개수 */
export const backendAlbumSummarySchema = z.object({
  totalPhotoCount: z.number().int(),
  totalItemCount: z.number().int(),
  recent: z.array(z.object({ photoId: id, url: z.string(), itemId: id.nullish() })).default([]),
  kinds: z
    .array(
      z.object({
        kind: z.string(),
        label: z.string(),
        photoCount: z.number().int(),
        itemCount: z.number().int(),
      }),
    )
    .default([]),
});
export type BackendAlbumSummary = z.infer<typeof backendAlbumSummarySchema>;

// ── 화면 모델 ─────────────────────────────────────────────

export type AlbumPhoto = { id: string; url: string; width: number | null; height: number | null };

/** 사진첩 한 칸 = 기록 한 건(사진 여러 장일 수 있다) 또는 인계받은 사진 */
export type AlbumItem = {
  /** 칸 ID. 기록 사진은 기록 ID, 인계 사진은 음수 itemId */
  id: string;
  /** 기록 사진이면 기록 ID (API-52 기록 상세로 이어진다) */
  recordId: string | null;
  handover: boolean;
  /** 관리 항목 코드 또는 HANDOVER */
  kind: string;
  kindLabel: string;
  /** 사진 시각 (기록이 있었던 때) */
  date: string;
  memo: string | null;
  photos: AlbumPhoto[];
};

export type AlbumPage = { items: AlbumItem[]; nextCursor: string | null };

/** 사진첩 종류 칩 하나 (사진이 있는 종류만 온다) */
export type AlbumKind = { code: string; label: string; photoCount: number; itemCount: number };

export type AlbumSummary = {
  photoCount: number;
  itemCount: number;
  /** 최근 사진 최대 5장. 누르면 그 사진이 붙은 칸부터 본다 */
  recent: { id: string; url: string; itemId: string | null }[];
  kinds: AlbumKind[];
};

export type AlbumQuery = {
  petId: string;
  /** 관리 항목 코드 하나. 없으면 전체 */
  kind?: string | null;
  cursor?: string | null;
  /** 1~50 */
  size?: number;
};

/** 한 쪽에 받는 칸 수 (스웨거 기본 30, 최대 50) */
export const ALBUM_PAGE_SIZE = 30;
/** 개체 상세에 보이는 최근 사진 수 */
export const ALBUM_PREVIEW_COUNT = 5;

const toId = (value: number | null | undefined) =>
  value === null || value === undefined ? null : String(value);

export function toAlbumItem(raw: BackendAlbumItem): AlbumItem {
  const recordId = toId(raw.recordId);
  return {
    id: toId(raw.itemId) ?? recordId ?? `${raw.kind}:${raw.date}`,
    recordId,
    handover: raw.itemType === "HANDOVER",
    kind: raw.kind,
    kindLabel: raw.kindLabel,
    date: raw.date,
    memo: raw.memo?.trim() ? raw.memo : null,
    photos: raw.photos
      .map((photo, index) => ({ photo, index }))
      .sort((a, b) => (a.photo.order ?? a.index) - (b.photo.order ?? b.index))
      .map(({ photo }) => photo)
      .map((photo) => ({
        id: String(photo.photoId),
        url: photo.url,
        width: photo.width ?? null,
        height: photo.height ?? null,
      })),
  };
}

export function toAlbumSummary(raw: BackendAlbumSummary): AlbumSummary {
  return {
    photoCount: raw.totalPhotoCount,
    itemCount: raw.totalItemCount,
    recent: raw.recent.map((photo) => ({
      id: String(photo.photoId),
      url: photo.url,
      itemId: toId(photo.itemId),
    })),
    // 사진이 많은 종류부터 놓는다 (Figma ② 칩 순서). 같으면 받은 순서 (filter 가 만든 새 배열이라 sort 해도 된다)
    kinds: raw.kinds
      .filter((kind) => kind.photoCount > 0)
      .map((kind) => ({
        code: kind.kind,
        label: kind.label,
        photoCount: kind.photoCount,
        itemCount: kind.itemCount,
      }))
      .sort((a, b) => b.photoCount - a.photoCount),
  };
}
