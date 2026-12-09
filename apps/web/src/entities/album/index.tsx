"use client";

import { useQueryClient } from "@tanstack/react-query";
import { refreshAlbumPhotos } from "@pabom/core/entities/album";
import type { AlbumItem } from "@pabom/core/domain/album";
import { cn } from "@/shared/lib/utils";

// 조회·표시 로직은 웹·앱이 함께 쓰는 @pabom/core 에 있다. 여기는 웹 UI만
export {
  albumCaptionLine,
  albumChips,
  albumCountLine,
  albumDateLabel,
  albumFeedTitle,
  albumItemsOf,
  albumKindOf,
  albumMosaic,
  albumQueries,
} from "@pabom/core/entities/album";

/** 사진첩 경로. 종류(kind)와 시작 칸(item)은 주소에 둔다 (뒤로 와도 고른 칩이 그대로) */
export function albumHref(petId: string, query: { kind?: string | null; item?: string } = {}) {
  const params = new URLSearchParams();
  if (query.kind) params.set("kind", query.kind);
  if (query.item) params.set("item", query.item);
  const search = params.toString();
  return `/pets/${petId}/album${query.item ? "/feed" : ""}${search ? `?${search}` : ""}`;
}

/**
 * 사진첩 사진. 10분짜리 주소라 못 그리면 사진첩 API 를 다시 불러 새 주소를 받는다 (IA 05).
 * 원본 비율로 올라오므로 칸에서는 가운데 기준으로 채운다 (Figma '사진 비율')
 */
export function AlbumImage({
  petId,
  src,
  className,
}: {
  petId: string;
  src: string;
  className?: string;
}) {
  const queryClient = useQueryClient();
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      draggable={false}
      onError={() => refreshAlbumPhotos(queryClient, petId)}
      className={cn("size-full bg-primary-100 object-cover", className)}
    />
  );
}

/** 여러 장 표시 (Figma 16px: 겹친 네모 두 개) */
export function MultiPhotoMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("relative block size-4", className)}>
      <span className="absolute top-0 left-[5px] size-[11px] rounded-[3px] border-[1.5px] border-white" />
      <span className="absolute top-[5px] left-0 size-[11px] rounded-[3px] bg-white" />
    </span>
  );
}

/** ② 격자 한 칸 (1:1). 사진이 여러 장인 기록은 오른쪽 위에 겹침 표시 */
export function AlbumTile({
  petId,
  item,
  onClick,
}: {
  petId: string;
  item: AlbumItem;
  onClick: () => void;
}) {
  const photo = item.photos[0];
  return (
    <button
      type="button"
      aria-label={`${item.kindLabel} 사진${item.photos.length > 1 ? ` ${item.photos.length}장` : ""} 보기`}
      onClick={onClick}
      className="relative aspect-square overflow-hidden rounded-lg bg-primary-100 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 active:opacity-80"
    >
      {photo ? <AlbumImage petId={petId} src={photo.url} /> : null}
      {item.photos.length > 1 ? <MultiPhotoMark className="absolute top-2 right-2" /> : null}
    </button>
  );
}
