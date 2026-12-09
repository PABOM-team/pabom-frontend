import { infiniteQueryOptions, queryOptions, type QueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";
import { albumApi } from "../api/endpoints";
import { queryKeys } from "../api/query-keys";
import {
  ALBUM_PREVIEW_COUNT,
  type AlbumItem,
  type AlbumKind,
  type AlbumSummary,
} from "../domain/album";

/**
 * 사진 주소는 10분짜리 Presigned URL 이다 (성공 응답 Cache-Control: no-store).
 * 5분이 지나면 다시 보일 때 새 주소를 받고, 9분이 지나면 캐시에서 버려 만료된 주소를 다시 쓰지 않는다
 */
const ALBUM_STALE_MS = 5 * 60 * 1000;
const ALBUM_GC_MS = 9 * 60 * 1000;

export const albumQueries = {
  summary: (petId: string) =>
    queryOptions({
      queryKey: queryKeys.albumSummary(petId),
      queryFn: () => albumApi.summary(petId),
      staleTime: ALBUM_STALE_MS,
      gcTime: ALBUM_GC_MS,
    }),
  /** 종류(kind)마다 따로 둔다. 칩을 바꾸면 그 종류의 첫 쪽부터 (커서 초기화) */
  list: (petId: string, kind: string | null) =>
    infiniteQueryOptions({
      queryKey: queryKeys.albumList(petId, kind),
      queryFn: ({ pageParam }) => albumApi.list({ petId, kind, cursor: pageParam }),
      initialPageParam: null as string | null,
      getNextPageParam: (last) => last.nextCursor,
      staleTime: ALBUM_STALE_MS,
      gcTime: ALBUM_GC_MS,
    }),
};

/** 같은 개체 사진이 여러 장 한꺼번에 깨져도 한 번만 다시 부른다 */
const REFRESH_GAP_MS = 10 * 1000;
const lastRefresh = new Map<string, number>();

/**
 * 사진을 못 그리면(주소 만료 등) 사진첩 API 를 다시 불러 새 주소를 받는다 (IA 05 '사진 URL 만료').
 * 연달아 실패해도 10초에 한 번만 부른다
 */
export function refreshAlbumPhotos(queryClient: QueryClient, petId: string, now = Date.now()) {
  const last = lastRefresh.get(petId) ?? 0;
  if (now - last < REFRESH_GAP_MS) return false;
  lastRefresh.set(petId, now);
  void queryClient.invalidateQueries({ queryKey: queryKeys.albumOf(petId) });
  return true;
}

/** 10월 5일 (월) */
export const albumDateLabel = (iso: string) =>
  format(parseISO(iso), "M월 d일 (EEE)", { locale: ko });

/** 종류 칩: 전체 + 사진이 있는 종류(사진 많은 순) */
export const albumChips = (summary: AlbumSummary | undefined) => [
  { code: null, label: "전체" } as const,
  ...(summary?.kinds ?? []).map((kind) => ({ code: kind.code, label: kind.label })),
];

export const albumKindOf = (summary: AlbumSummary | undefined, code: string | null) =>
  code === null ? undefined : summary?.kinds.find((kind) => kind.code === code);

/** 기록 13개 · 사진 17장 / 메모 6개 · 사진 8장 */
export function albumCountLine(summary: AlbumSummary, kind: AlbumKind | undefined) {
  const [label, items, photos] = kind
    ? [kind.label, kind.itemCount, kind.photoCount]
    : ["기록", summary.itemCount, summary.photoCount];
  return `${label} ${items}개 · 사진 ${photos}장`;
}

/** 스크롤해서 보기 화면 제목: 메모 사진 / 전체 사진 (인계받은 사진처럼 이미 '사진'으로 끝나면 그대로) */
export const albumFeedTitle = (label: string | null | undefined) =>
  !label ? "전체 사진" : label.endsWith("사진") ? label : `${label} 사진`;

/** 크게 보기 아래 글: 콩이 · 메모 · 10월 5일 (월) */
export const albumCaptionLine = (petName: string | undefined, item: AlbumItem) =>
  [petName, item.kindLabel, albumDateLabel(item.date)].filter(Boolean).join(" · ");

/**
 * 개체 상세 미리보기 모자이크: 큰 사진 1장 + 작은 사진 최대 4장.
 * 마지막 칸에 보이지 않은 나머지 사진 수(+8)를 얹는다
 */
export function albumMosaic(summary: AlbumSummary) {
  const [main, ...rest] = summary.recent.slice(0, ALBUM_PREVIEW_COUNT);
  const shown = (main ? 1 : 0) + rest.length;
  return { main, rest, more: Math.max(0, summary.photoCount - shown) };
}

/** 불러온 쪽들을 한 줄로 (같은 칸이 두 쪽에 걸쳐 오면 한 번만) */
export const albumItemsOf = (pages: { items: AlbumItem[] }[] | undefined) => [
  ...new Map((pages ?? []).flatMap((page) => page.items).map((item) => [item.id, item])).values(),
];
