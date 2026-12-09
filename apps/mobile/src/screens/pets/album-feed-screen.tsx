import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type ScrollViewInstance,
  type NativeSyntheticEvent,
} from "react-native";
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
import { LoadError, Skeleton, Spinner, StateMessage } from "@/shared/ui/display";
import { PhotoViewer } from "@/shared/ui/photo-viewer";
import { Screen } from "@/shared/ui/screen";
import { Text } from "@/shared/ui/text";
import { alpha, colors, radius, semantic } from "@/shared/ui/theme";
import { TopBar } from "@/shared/ui/top-bar";
import { PetNotFound } from "./pet-not-found";

/** Figma 본문 좌우 여백 */
const GUTTER = 16;
/** 카드 사이 */
const CARD_GAP = 12;
/** 누른 칸을 찾으려고 더 불러오는 쪽 수의 끝 (30칸 × 10쪽) */
const FIND_PAGE_LIMIT = 10;
/** 끝에서 이만큼 안으로 들어오면 다음 쪽을 불러온다 */
const END_THRESHOLD = 800;

/**
 * 사진첩 ③ 스크롤해서 보기: 누른 사진의 기록부터 흰 카드로 이어 본다 (인스타그램 격자 → 피드처럼).
 * '전체'로 들어오면 카드마다 종류 이름이 붙는다(③-2). 사진을 누르면 크게 보기(③-3)
 */
export function AlbumFeedScreen() {
  const {
    petId,
    kind = null,
    item: startId = null,
  } = useLocalSearchParams<{ petId: string; kind?: string; item?: string }>();
  const { width } = useWindowDimensions();
  const cardWidth = width - GUTTER * 2;
  const pet = useQuery(petQueries.detail(petId));
  const summary = useQuery(albumQueries.summary(petId));
  const query = useInfiniteQuery(albumQueries.list(petId, kind));
  const [viewing, setViewing] = useState<{ item: AlbumItem; index: number } | null>(null);
  const [current, setCurrent] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  /** 카드의 세로 위치. 시작 칸으로 옮기고 위 '1 / 13'을 바꾸는 데만 쓴다 (화면 상태 아님) */
  const offsets = useRef(new Map<string, number>());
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

  if (summary.isError && getHttpStatus(summary.error) === 404) return <PetNotFound />;

  const target = items[Math.max(startIndex, 0)];
  /** 시작 카드가 자리를 잡으면 그 카드를 맨 위에 두고 시작한다 (한 번만). 못 찾으면 맨 위부터 */
  const place = (id: string, y: number) => {
    offsets.current.set(id, y);
    if (placed.current || searching || id !== target?.id) return;
    placed.current = true;
    scroller.current?.scrollTo({ y: Math.max(y - 8, 0), animated: false });
    setCurrent(Math.max(startIndex, 0));
  };

  const selected = albumKindOf(summary.data, kind);
  const total =
    (selected ? selected.itemCount : kind ? null : summary.data?.itemCount) ?? items.length;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    // 화면 위 1/3 선을 지난 마지막 카드가 지금 보는 카드
    const line = contentOffset.y + layoutMeasurement.height / 3;
    const index = items.reduce(
      (found, item, i) => ((offsets.current.get(item.id) ?? Infinity) <= line ? i : found),
      0,
    );
    if (index !== current) setCurrent(index);
    const nearEnd =
      contentOffset.y + layoutMeasurement.height >= contentSize.height - END_THRESHOLD;
    if (nearEnd && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  };

  return (
    <Screen>
      <TopBar
        title={albumFeedTitle(selected?.label ?? (kind ? items[0]?.kindLabel : null))}
        fallbackHref={{
          pathname: "/pets/[petId]/album",
          params: { petId, ...(kind ? { kind } : {}) },
        }}
        trailing={
          items.length ? (
            <Text
              variant="body-lg"
              weight="medium"
              color={semantic.subtleForeground}
              style={styles.position}
            >
              {`${Math.min(current + 1, total)} / ${total}`}
            </Text>
          ) : null
        }
      />
      {query.isPending || searching ? (
        <View style={styles.skeletons}>
          <Skeleton width={cardWidth} height={cardWidth} style={{ borderRadius: radius["2xl"] }} />
          <Skeleton height={64} style={{ borderRadius: radius["2xl"] }} />
        </View>
      ) : query.isError ? (
        <LoadError screen="pet_album_feed" error={query.error} onRetry={() => query.refetch()} />
      ) : items.length === 0 ? (
        <StateMessage icon={null} title="사진이 없어요" style={styles.center} />
      ) : (
        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={styles.list}
          onScroll={onScroll}
          scrollEventThrottle={32}
        >
          {items.map((item) => (
            <View key={item.id} onLayout={(e) => place(item.id, e.nativeEvent.layout.y)}>
              <AlbumCard
                petId={petId}
                item={item}
                width={cardWidth}
                // 한 종류로 거르면 제목에 이미 있으니 카드에는 날짜와 글만 (Figma ③ · ③-2)
                showKind={!kind}
                onPhoto={(index) => setViewing({ item, index })}
              />
            </View>
          ))}
          <View style={styles.footer}>{isFetchingNextPage ? <Spinner /> : null}</View>
        </ScrollView>
      )}
      <PhotoViewer
        open={Boolean(viewing)}
        onOpenChange={(open) => !open && setViewing(null)}
        photos={viewing?.item.photos ?? []}
        initialIndex={viewing?.index ?? 0}
        caption={
          viewing ? (
            <>
              <Text variant="body-lg" weight="bold" color={colors.white}>
                {albumCaptionLine(pet.data?.pet.name, viewing.item)}
              </Text>
              {viewing.item.memo ? (
                <Text variant="body-lg" color={colors.white}>
                  {viewing.item.memo}
                </Text>
              ) : null}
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
  width,
  showKind,
  onPhoto,
}: {
  petId: string;
  item: AlbumItem;
  width: number;
  showKind: boolean;
  onPhoto: (index: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const many = item.photos.length > 1;
  const date = albumDateLabel(item.date);

  return (
    <View style={styles.card}>
      <View>
        <ScrollView
          horizontal
          pagingEnabled
          scrollEnabled={many}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        >
          {item.photos.map((photo, i) => (
            <Pressable
              key={photo.id}
              accessibilityRole="imagebutton"
              accessibilityLabel={`사진 크게 보기${many ? ` (${i + 1} / ${item.photos.length})` : ""}`}
              onPress={() => onPhoto(i)}
              style={{ width, height: width }}
            >
              <AlbumImage petId={petId} src={photo.url} />
            </Pressable>
          ))}
        </ScrollView>
        {many ? (
          <>
            <View style={styles.counter} pointerEvents="none">
              <Text variant="body-md" weight="medium" color={colors.white}>
                {`${index + 1} / ${item.photos.length}`}
              </Text>
            </View>
            <View style={styles.dots} pointerEvents="none" accessibilityElementsHidden>
              {item.photos.map((photo, i) => (
                <View
                  key={photo.id}
                  style={[
                    styles.dot,
                    { backgroundColor: i === index ? colors.white : alpha(colors.white, 0.5) },
                  ]}
                />
              ))}
            </View>
          </>
        ) : null}
      </View>
      <View style={styles.body}>
        {showKind ? (
          <View style={styles.titleRow}>
            <Text variant="body-xl" weight="bold" numberOfLines={1} style={styles.kind}>
              {item.kindLabel}
            </Text>
            <Text variant="body-lg" weight="medium" color={semantic.subtleForeground}>
              {date}
            </Text>
          </View>
        ) : (
          <Text variant="body-lg" weight="medium" color={semantic.subtleForeground}>
            {date}
          </Text>
        )}
        {item.memo ? (
          <Text variant="body-xl" weight="medium" style={styles.memo}>
            {item.memo}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  position: { paddingRight: 10 },
  skeletons: { gap: 12, paddingHorizontal: GUTTER, paddingTop: 8 },
  center: { flex: 1, justifyContent: "center" },
  list: { gap: CARD_GAP, paddingHorizontal: GUTTER, paddingTop: 8, paddingBottom: 40 },
  card: { overflow: "hidden", borderRadius: radius["2xl"], backgroundColor: semantic.card },
  counter: {
    position: "absolute",
    top: 16,
    right: 16,
    height: 24,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  dots: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 14,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  body: { gap: 6, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16 },
  titleRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12,
  },
  kind: { flex: 1, minWidth: 0 },
  memo: { lineHeight: 24 },
  footer: { alignItems: "center", paddingVertical: 20 },
});
