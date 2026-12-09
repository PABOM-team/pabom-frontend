import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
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
import { LoadError, Skeleton, Spinner, StateMessage } from "@/shared/ui/display";
import { PhotographIcon } from "@/shared/ui/icons";
import { Screen } from "@/shared/ui/screen";
import { Text } from "@/shared/ui/text";
import { radius, semantic } from "@/shared/ui/theme";
import { TopBar } from "@/shared/ui/top-bar";
import { PetNotFound } from "./pet-not-found";

/** Figma 본문 좌우 여백 */
const GUTTER = 16;
/** 격자 칸 사이 (Figma 116 칸 · 5 간격) */
const GAP = 5;
const COLUMNS = 3;

/** 사진첩 ② 전체 보기: 기록에 붙인 사진을 최신순 3열로. 위 종류 칩으로 거른다 */
export function AlbumScreen() {
  const { petId, kind = null } = useLocalSearchParams<{ petId: string; kind?: string }>();
  const pet = useQuery(petQueries.detail(petId));
  const summary = useQuery(albumQueries.summary(petId));

  if (summary.isError && getHttpStatus(summary.error) === 404) return <PetNotFound />;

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
        fallbackHref={{ pathname: "/pets/[petId]", params: { petId } }}
      />
      <View style={styles.top}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipScroll}
          contentContainerStyle={styles.chips}
          accessibilityLabel="사진 종류"
        >
          {chips.map(({ code, label }) => {
            const on = code === active;
            return (
              <Pressable
                key={code ?? "all"}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => router.setParams({ kind: code ?? undefined })}
                style={[styles.chip, on && styles.chipSelected]}
              >
                <Text
                  variant="body-lg"
                  weight="semibold"
                  color={on ? semantic.inverseForeground : semantic.secondaryText}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {summary.data ? (
          <Text variant="body-lg" weight="medium" color={semantic.subtleForeground}>
            {albumCountLine(summary.data, selected)}
          </Text>
        ) : (
          <Skeleton shape="bar" height={19} width={128} />
        )}
      </View>
      {summary.isError ? (
        <LoadError screen="pet_album" error={summary.error} onRetry={() => summary.refetch()} />
      ) : summary.data?.photoCount === 0 ? (
        <StateMessage
          icon={<PhotographIcon />}
          title="아직 사진이 없어요"
          description={"기록에 사진을 붙이면\n여기에 모여요"}
          style={styles.center}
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
  const { width } = useWindowDimensions();
  const size = (width - GUTTER * 2 - GAP * (COLUMNS - 1)) / COLUMNS;
  const query = useInfiniteQuery(albumQueries.list(petId, kind));
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;

  if (query.isPending) {
    return (
      <View style={[styles.grid, styles.skeletons]}>
        {Array.from({ length: 9 }, (_, i) => (
          <Skeleton key={i} width={size} height={size} />
        ))}
      </View>
    );
  }
  if (query.isError) {
    return <LoadError screen="pet_album" error={query.error} onRetry={() => query.refetch()} />;
  }

  return (
    <FlatList
      data={albumItemsOf(query.data.pages)}
      keyExtractor={(item) => item.id}
      numColumns={COLUMNS}
      style={{ flex: 1 }}
      contentContainerStyle={styles.grid}
      columnWrapperStyle={{ gap: GAP }}
      onEndReachedThreshold={1.5}
      onEndReached={() => {
        if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
      }}
      renderItem={({ item }) => (
        <AlbumTile petId={petId} item={item} size={size} onPress={() => onOpen(item.id)} />
      )}
      ListEmptyComponent={
        <StateMessage
          compact
          icon={null}
          title="이 종류의 사진이 없어요"
          style={{ paddingTop: 80 }}
        />
      }
      ListFooterComponent={
        <View style={styles.footer}>{isFetchingNextPage ? <Spinner /> : null}</View>
      }
    />
  );
}

const styles = StyleSheet.create({
  top: { gap: 12, paddingHorizontal: GUTTER, paddingTop: 8, paddingBottom: 10 },
  chipScroll: { marginHorizontal: -GUTTER, flexGrow: 0 },
  chips: { gap: 6, paddingHorizontal: GUTTER },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: semantic.card,
  },
  chipSelected: { backgroundColor: semantic.inverse },
  center: { flex: 1, justifyContent: "center" },
  grid: { gap: GAP, paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 40 },
  skeletons: { flexDirection: "row", flexWrap: "wrap" },
  footer: { alignItems: "center", paddingVertical: 20 },
});
