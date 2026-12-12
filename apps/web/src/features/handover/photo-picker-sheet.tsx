"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AlbumImage, albumItemsOf, albumQueries } from "@/entities/album";
import { HANDOVER_PHOTO_MAX } from "@pabom/core/domain/handover";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { AreaError, Skeleton } from "@/shared/ui/display";
import { Sheet } from "@/shared/ui/sheet";
import { toast } from "@/shared/ui/toast";

export type PickedPhoto = { id: string; url: string };

/** 사진첩에서 넘길 사진 고르기. 열 때마다 지금 고른 사진에서 시작하고, 아래 버튼을 눌러야 바뀐다 */
export function PhotoPickerSheet({
  petId,
  open,
  value,
  onOpenChange,
  onChange,
}: {
  petId: string;
  open: boolean;
  value: PickedPhoto[];
  onOpenChange: (open: boolean) => void;
  onChange: (photos: PickedPhoto[]) => void;
}) {
  const [picked, setPicked] = useState(value);
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setPicked(value);
  }

  const toggle = (photo: PickedPhoto) => {
    if (picked.some((p) => p.id === photo.id)) {
      setPicked(picked.filter((p) => p.id !== photo.id));
    } else if (picked.length >= HANDOVER_PHOTO_MAX) {
      toast(`사진은 ${HANDOVER_PHOTO_MAX}장까지 고를 수 있어요`);
    } else {
      setPicked([...picked, photo]);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="넘길 사진 고르기"
      description={`대표 사진 말고 ${HANDOVER_PHOTO_MAX}장까지 더 넘길 수 있어요`}
      footer={
        <Button
          size="xl"
          className="flex-1"
          onClick={() => {
            onChange(picked);
            onOpenChange(false);
          }}
        >
          {picked.length > 0 ? `${picked.length}장 고르기` : "사진은 넘기지 않기"}
        </Button>
      }
    >
      {open ? <PhotoGrid petId={petId} picked={picked} onToggle={toggle} /> : null}
    </Sheet>
  );
}

function PhotoGrid({
  petId,
  picked,
  onToggle,
}: {
  petId: string;
  picked: PickedPhoto[];
  onToggle: (photo: PickedPhoto) => void;
}) {
  const query = useInfiniteQuery(albumQueries.list(petId, null));

  if (query.isPending) {
    return (
      <div className="grid grid-cols-3 gap-[5px]">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="aspect-square h-auto" />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return <AreaError message="사진을 불러오지 못했어요" onRetry={() => query.refetch()} />;
  }

  const photos = albumItemsOf(query.data.pages).flatMap((item) =>
    item.photos.map((photo) => ({ ...photo, label: item.kindLabel })),
  );
  return (
    <>
      <div className="grid grid-cols-3 gap-[5px]">
        {photos.map((photo) => {
          const order = picked.findIndex((p) => p.id === photo.id) + 1;
          return (
            <button
              key={photo.id}
              type="button"
              aria-pressed={order > 0}
              aria-label={`${photo.label} 사진${order ? `, ${order}번째로 고름` : ""}`}
              onClick={() => onToggle({ id: photo.id, url: photo.url })}
              className="relative aspect-square overflow-hidden rounded-lg bg-primary-100 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <AlbumImage petId={petId} src={photo.url} />
              {order ? (
                <span className="absolute inset-0 rounded-lg border-3 border-primary" />
              ) : null}
              <span
                className={cn(
                  "absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full border-[1.5px] border-white text-body-md font-semibold text-white",
                  order ? "bg-primary" : "bg-black/20",
                )}
              >
                {order || null}
              </span>
            </button>
          );
        })}
      </div>
      {query.hasNextPage ? (
        <Button
          variant="secondary"
          size="lg"
          className="mt-3 w-full"
          loading={query.isFetchingNextPage}
          onClick={() => query.fetchNextPage()}
        >
          사진 더 보기
        </Button>
      ) : null}
    </>
  );
}
