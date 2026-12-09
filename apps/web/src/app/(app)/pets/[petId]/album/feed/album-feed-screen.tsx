"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { notFound, useParams, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type UIEvent } from "react";
import {
  albumCaptionLine,
  albumDateLabel,
  albumFeedTitle,
  albumItemsOf,
  albumKindOf,
  albumQueries,
  AlbumImage,
} from "@/entities/album";
import { petQueries } from "@/entities/pet";
import { getHttpStatus } from "@pabom/core/api/errors";
import type { AlbumItem } from "@pabom/core/domain/album";
import { cn } from "@/shared/lib/utils";
import { LoadError, Skeleton, Spinner, StateMessage } from "@/shared/ui/display";
import { PhotoViewer } from "@/shared/ui/photo-viewer";
import { Screen } from "@/shared/ui/screen";
import { TopBar } from "@/shared/ui/top-bar";

/** 누른 칸을 찾으려고 더 불러오는 쪽 수의 끝 (30칸 × 10쪽) */
const FIND_PAGE_LIMIT = 10;

/**
 * 사진첩 ③ 스크롤해서 보기: 누른 사진의 기록부터 흰 카드로 이어 본다 (인스타그램 격자 → 피드처럼).
 * '전체'로 들어오면 카드마다 종류 이름이 붙는다(③-2). 사진을 누르면 크게 보기(③-3)
 */
export function AlbumFeedScreen() {
  const { petId } = useParams<{ petId: string }>();
  const search = useSearchParams();
  const kind = search.get("kind");
  const startId = search.get("item");
  const pet = useQuery(petQueries.detail(petId));
  const summary = useQuery(albumQueries.summary(petId));
  const query = useInfiniteQuery(albumQueries.list(petId, kind));
  const [viewing, setViewing] = useState<{ item: AlbumItem; index: number } | null>(null);
  const [current, setCurrent] = useState(0);
  const scroller = useRef<HTMLElement>(null);
  const cards = useRef(new Map<string, HTMLElement>());
  const placed = useRef(false);

  const items = albumItemsOf(query.data?.pages);
  const startIndex = startId ? items.findIndex((item) => item.id === startId) : 0;
  const pageCount = query.data?.pages.length ?? 0;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  const searching = startIndex < 0 && hasNextPage && pageCount < FIND_PAGE_LIMIT;

  // 누른 칸이 아직 안 불러온 쪽에 있으면 더 불러온다
  useEffect(() => {
    if (searching && !isFetchingNextPage) void fetchNextPage();
  }, [searching, isFetchingNextPage, fetchNextPage]);

  // 누른 칸을 맨 위에 두고 시작한다 (한 번만). 못 찾으면 맨 위부터
  useLayoutEffect(() => {
    if (placed.current || !query.isSuccess || searching || !scroller.current) return;
    placed.current = true;
    const index = Math.max(startIndex, 0);
    const card = items[index] ? cards.current.get(items[index].id) : undefined;
    if (card) scroller.current.scrollTop = card.offsetTop - 8;
    setCurrent(index);
  }, [query.isSuccess, searching, startIndex, items]);

  if (summary.isError && getHttpStatus(summary.error) === 404) notFound();

  const selected = albumKindOf(summary.data, kind);
  const total =
    (selected ? selected.itemCount : kind ? null : summary.data?.itemCount) ?? items.length;
  const petName = pet.data?.pet.name;

  const onScroll = (e: UIEvent<HTMLElement>) => {
    const el = e.currentTarget;
    // 화면 위 1/3 선을 지난 마지막 카드가 지금 보는 카드
    const line = el.scrollTop + el.clientHeight / 3;
    const index = items.reduce(
      (found, item, i) => ((cards.current.get(item.id)?.offsetTop ?? Infinity) <= line ? i : found),
      0,
    );
    if (index !== current) setCurrent(index);
    if (
      el.scrollTop + el.clientHeight >= el.scrollHeight - 800 &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      void fetchNextPage();
    }
  };

  return (
    <Screen>
      <TopBar
        title={albumFeedTitle(selected?.label ?? (kind ? items[0]?.kindLabel : null))}
        fallbackHref={`/pets/${petId}/album${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`}
        trailing={
          items.length ? (
            <span className="pr-2.5 text-body-lg font-medium text-subtle-foreground tabular-nums">
              {Math.min(current + 1, total)} / {total}
            </span>
          ) : null
        }
      />
      {query.isPending || searching ? (
        <div className="flex flex-col gap-3 px-4 pt-2">
          <Skeleton className="aspect-square rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
        </div>
      ) : query.isError ? (
        <LoadError screen="pet_album_feed" error={query.error} onRetry={() => query.refetch()} />
      ) : items.length === 0 ? (
        <StateMessage icon={null} title="사진이 없어요" className="flex-1 justify-center" />
      ) : (
        <main
          ref={scroller}
          onScroll={onScroll}
          className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-10"
        >
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li
                key={item.id}
                ref={(el) => {
                  if (el) cards.current.set(item.id, el);
                  else cards.current.delete(item.id);
                }}
              >
                <AlbumCard
                  petId={petId}
                  item={item}
                  // 한 종류로 거르면 제목에 이미 있으니 카드에는 날짜와 글만 (Figma ③ · ③-2)
                  showKind={!kind}
                  onPhoto={(index) => setViewing({ item, index })}
                />
              </li>
            ))}
          </ul>
          <div className="flex justify-center py-5">{isFetchingNextPage ? <Spinner /> : null}</div>
        </main>
      )}
      <PhotoViewer
        open={Boolean(viewing)}
        onOpenChange={(open) => !open && setViewing(null)}
        photos={viewing?.item.photos ?? []}
        initialIndex={viewing?.index ?? 0}
        caption={
          viewing ? (
            <>
              <p className="font-bold">{albumCaptionLine(petName, viewing.item)}</p>
              {viewing.item.memo ? <p>{viewing.item.memo}</p> : null}
            </>
          ) : null
        }
      />
    </Screen>
  );
}

/** 흰 카드: 1:1 사진(여러 장이면 옆으로 넘김 · 1 / 2 · 아래 점) + 종류 · 날짜 + 메모 */
function AlbumCard({
  petId,
  item,
  showKind,
  onPhoto,
}: {
  petId: string;
  item: AlbumItem;
  showKind: boolean;
  onPhoto: (index: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const many = item.photos.length > 1;
  const date = albumDateLabel(item.date);

  return (
    <article className="overflow-hidden rounded-2xl bg-card">
      <div className="relative">
        <div
          onScroll={(e) => {
            const el = e.currentTarget;
            setIndex(Math.round(el.scrollLeft / el.clientWidth));
          }}
          className="scrollbar-none flex snap-x snap-mandatory overflow-x-auto"
        >
          {item.photos.map((photo, i) => (
            <button
              key={photo.id}
              type="button"
              aria-label={`사진 크게 보기${many ? ` (${i + 1} / ${item.photos.length})` : ""}`}
              onClick={() => onPhoto(i)}
              className="aspect-square w-full shrink-0 snap-center outline-none focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset"
            >
              <AlbumImage petId={petId} src={photo.url} />
            </button>
          ))}
        </div>
        {many ? (
          <>
            <span className="pointer-events-none absolute top-4 right-4 flex h-6 items-center rounded-full bg-black/50 px-3 text-body-md font-medium text-white tabular-nums">
              {index + 1} / {item.photos.length}
            </span>
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-3.5 flex justify-center gap-1.5"
            >
              {item.photos.map((photo, i) => (
                <span
                  key={photo.id}
                  className={cn("size-1.5 rounded-full", i === index ? "bg-white" : "bg-white/50")}
                />
              ))}
            </span>
          </>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5 px-4 pt-3.5 pb-4">
        {showKind ? (
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-body-xl font-bold text-foreground">
              {item.kindLabel}
            </span>
            <span className="shrink-0 text-body-lg font-medium text-subtle-foreground">{date}</span>
          </div>
        ) : (
          <span className="text-body-lg font-medium text-subtle-foreground">{date}</span>
        )}
        {item.memo ? (
          <p className="text-body-xl leading-normal font-medium break-words whitespace-pre-line text-foreground">
            {item.memo}
          </p>
        ) : null}
      </div>
    </article>
  );
}
