"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { notFound, useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  albumChips,
  albumCountLine,
  albumHref,
  albumItemsOf,
  albumKindOf,
  albumQueries,
  AlbumTile,
} from "@/entities/album";
import { petQueries } from "@/entities/pet";
import { getHttpStatus } from "@pabom/core/api/errors";
import { cn } from "@/shared/lib/utils";
import { LoadError, Skeleton, Spinner, StateMessage } from "@/shared/ui/display";
import { PhotographIcon } from "@/shared/ui/icons";
import { Screen } from "@/shared/ui/screen";
import { TopBar } from "@/shared/ui/top-bar";

/**
 * ③에서 돌아왔을 때 보던 자리로 (Figma '뒤로 가기: 고른 칩과 스크롤 위치 그대로').
 * 칩은 주소에, 스크롤 위치는 여기에 둔다 (화면을 다시 그려도 남는다)
 */
const scrollMemory = new Map<string, number>();

/** 사진첩 ② 전체 보기: 기록에 붙인 사진을 최신순 3열로. 위 종류 칩으로 거른다 */
export function AlbumScreen() {
  const { petId } = useParams<{ petId: string }>();
  const kind = useSearchParams().get("kind");
  const router = useRouter();
  const pet = useQuery(petQueries.detail(petId));
  const summary = useQuery(albumQueries.summary(petId));

  if (summary.isError && getHttpStatus(summary.error) === 404) notFound();

  const chips = albumChips(summary.data);
  const selected = albumKindOf(summary.data, kind);
  // 주소의 종류에 사진이 더 없으면(지웠거나 바꿨으면) 전체로 본다
  const active = summary.data && !selected ? null : kind;
  const petName = pet.data?.pet.name;

  return (
    <Screen>
      <TopBar
        title={petName ? `${petName}의 사진첩` : "사진첩"}
        // 칩을 골라 두었어도 '전체'로 돌아가지 않고 바로 개체 상세로 (Figma ②의 ‹)
        fallbackHref={`/pets/${petId}`}
      />
      <div className="flex shrink-0 flex-col gap-3 px-4 pt-2 pb-2.5">
        <div
          role="group"
          aria-label="사진 종류"
          className="-mx-4 scrollbar-none flex gap-1.5 overflow-x-auto px-4"
        >
          {chips.map(({ code, label }) => {
            const on = code === active;
            return (
              <button
                key={code ?? "all"}
                type="button"
                aria-pressed={on}
                onClick={() => router.replace(albumHref(petId, { kind: code }), { scroll: false })}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-[7px] text-body-lg font-semibold transition-colors",
                  on
                    ? "bg-inverse text-inverse-foreground"
                    : "bg-card text-secondary-text hover:bg-gray-200",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        {summary.data ? (
          <p className="text-body-lg font-medium text-subtle-foreground">
            {albumCountLine(summary.data, selected)}
          </p>
        ) : (
          <Skeleton className="h-[19px] w-32" />
        )}
      </div>
      {summary.isError ? (
        <LoadError screen="pet_album" error={summary.error} onRetry={() => summary.refetch()} />
      ) : summary.data?.photoCount === 0 ? (
        <StateMessage
          icon={<PhotographIcon />}
          title="아직 사진이 없어요"
          description={"기록에 사진을 붙이면\n여기에 모여요"}
          className="flex-1 justify-center"
        />
      ) : (
        <AlbumGrid
          // 칩을 바꾸면 그 종류의 첫 쪽부터 (커서 초기화)
          key={active ?? "all"}
          petId={petId}
          kind={active}
          onOpen={(item) => router.push(albumHref(petId, { kind: active, item }))}
        />
      )}
    </Screen>
  );
}

function AlbumGrid({
  petId,
  kind,
  onOpen,
}: {
  petId: string;
  kind: string | null;
  onOpen: (itemId: string) => void;
}) {
  const query = useInfiniteQuery(albumQueries.list(petId, kind));
  const scroller = useRef<HTMLElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const restored = useRef(false);
  const memoryKey = `${petId}:${kind ?? "all"}`;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  const loaded = query.isSuccess;

  // 끝이 보이면 다음 쪽을 불러온다
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { root: scroller.current, rootMargin: "400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, loaded]);

  // ③에서 돌아오면 보던 자리로
  useEffect(() => {
    if (!loaded || restored.current || !scroller.current) return;
    restored.current = true;
    scroller.current.scrollTop = scrollMemory.get(memoryKey) ?? 0;
  }, [loaded, memoryKey]);

  if (query.isPending) {
    return (
      <div className="grid grid-cols-3 gap-[5px] px-4 pt-2.5">
        {Array.from({ length: 9 }, (_, i) => (
          <Skeleton key={i} className="aspect-square rounded-lg" />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return <LoadError screen="pet_album" error={query.error} onRetry={() => query.refetch()} />;
  }

  const items = albumItemsOf(query.data.pages);

  return (
    <main
      ref={scroller}
      onScroll={(e) => scrollMemory.set(memoryKey, e.currentTarget.scrollTop)}
      className="min-h-0 flex-1 animate-in overflow-y-auto overscroll-contain px-4 pt-2.5 pb-10 duration-250 ease-out fade-in-0"
    >
      {items.length === 0 ? (
        <StateMessage compact icon={null} title="이 종류의 사진이 없어요" className="pt-20" />
      ) : (
        <div className="grid grid-cols-3 gap-[5px]">
          {items.map((item) => (
            <AlbumTile key={item.id} petId={petId} item={item} onClick={() => onOpen(item.id)} />
          ))}
        </div>
      )}
      <div ref={sentinel} className="flex justify-center py-5">
        {isFetchingNextPage ? <Spinner /> : null}
      </div>
    </main>
  );
}
