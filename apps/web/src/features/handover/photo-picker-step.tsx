"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AlbumImage, albumItemsOf, albumQueries } from "@/entities/album";
import { PetPhoto } from "@/entities/pet";
import { HANDOVER_PHOTO_MAX } from "@pabom/core/domain/handover";
import {
  HANDOVER_PHOTO_COVER_ONLY,
  HANDOVER_PHOTO_LIMIT,
  handoverPhotoDone,
  handoverPhotoEmptyHint,
  handoverPhotoPickHint,
} from "@pabom/core/entities/handover";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { AreaError, Skeleton } from "@/shared/ui/display";
import { ScreenBody, ScreenFooter } from "@/shared/ui/screen";
import { toast } from "@/shared/ui/toast";

export type PickedPhoto = { id: string; url: string };

const TILE = "relative aspect-square overflow-hidden rounded-md bg-primary-100";

/**
 * SCR-T01 사진 고르기 (2차 · 대표 1 + 최대 10장). 대표 사진은 첫 칸에 늘 골라져 있고,
 * 사진첩 사진은 누른 순서대로 1~10. 아래 버튼을 눌러야 1/2 화면에 반영된다
 */
export function PhotoPickerStep({
  petId,
  coverUrl,
  value,
  onDone,
}: {
  petId: string;
  coverUrl: string | null;
  value: PickedPhoto[];
  onDone: (photos: PickedPhoto[]) => void;
}) {
  const [picked, setPicked] = useState(value);
  const hasCover = Boolean(coverUrl);
  const query = useInfiniteQuery(albumQueries.list(petId, null));
  const scroller = useRef<HTMLElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;
  const loaded = query.isSuccess;

  // 끝이 보이면 다음 쪽을 불러온다. 실패하면 '다시 시도'를 누를 때까지 멈춘다
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage || isFetchNextPageError) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { root: scroller.current, rootMargin: "400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage, loaded]);

  const photos = query.data
    ? albumItemsOf(query.data.pages).flatMap((item) =>
        item.photos.map((photo) => ({ ...photo, label: item.kindLabel })),
      )
    : [];
  const empty = loaded && photos.length === 0 && !hasNextPage;

  const toggle = (photo: PickedPhoto) => {
    if (picked.some((p) => p.id === photo.id)) {
      setPicked(picked.filter((p) => p.id !== photo.id));
    } else if (picked.length >= HANDOVER_PHOTO_MAX) {
      toast(HANDOVER_PHOTO_LIMIT);
    } else {
      setPicked([...picked, photo]);
    }
  };

  return (
    <>
      <ScreenBody ref={scroller} flush gap={24} className="px-4 pt-4">
        <p className="text-body-lg font-medium text-gray-700">
          {empty ? handoverPhotoEmptyHint(hasCover) : handoverPhotoPickHint(hasCover)}
        </p>
        {query.isError && !query.data ? (
          <AreaError message="사진을 불러오지 못했어요" onRetry={() => query.refetch()} />
        ) : (
          <div className="grid grid-cols-3 gap-1">
            {hasCover ? (
              <div className={TILE}>
                <PetPhoto src={coverUrl} className="absolute inset-0 size-full rounded-md" />
                <Selected label="대표" />
              </div>
            ) : null}
            {query.isPending
              ? Array.from({ length: 5 }, (_, i) => (
                  <Skeleton key={i} className="aspect-square h-auto rounded-md" />
                ))
              : photos.map((photo) => {
                  const order = picked.findIndex((p) => p.id === photo.id) + 1;
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      aria-pressed={order > 0}
                      aria-label={`${photo.label} 사진${order ? `, ${order}번째로 고름` : ""}`}
                      onClick={() => toggle({ id: photo.id, url: photo.url })}
                      className={cn(
                        TILE,
                        "outline-none",
                        "focus-visible:ring-3 focus-visible:ring-ring/40",
                      )}
                    >
                      <AlbumImage petId={petId} src={photo.url} />
                      {order ? (
                        <Selected label={String(order)} />
                      ) : (
                        <span className="absolute top-2 right-2 size-6 rounded-full border-[1.5px] border-white bg-gray-900/20" />
                      )}
                    </button>
                  );
                })}
          </div>
        )}
        {isFetchNextPageError ? (
          <AreaError message="사진을 불러오지 못했어요" onRetry={() => void fetchNextPage()} />
        ) : null}
        <div ref={sentinel} aria-hidden className="h-px" />
      </ScreenBody>
      <ScreenFooter className="px-4">
        <Button size="xl" disabled={query.isPending} onClick={() => onDone(empty ? [] : picked)}>
          {empty && hasCover ? HANDOVER_PHOTO_COVER_ONLY : handoverPhotoDone(picked.length)}
        </Button>
      </ScreenFooter>
    </>
  );
}

/** 고른 칸: 파란 테두리 3 + 오른쪽 위 순서 알약 (대표 / 1~10) */
function Selected({ label }: { label: string }) {
  return (
    <>
      <span className="pointer-events-none absolute inset-0 rounded-md border-3 border-primary" />
      <span className="absolute top-2 right-2 flex h-6 items-center rounded-full bg-primary px-2 text-body-xl font-semibold text-white">
        {label}
      </span>
    </>
  );
}
