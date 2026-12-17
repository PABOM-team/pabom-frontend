import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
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
import { Button } from "@/shared/ui/button";
import { AreaError, Skeleton } from "@/shared/ui/display";
import { PAGE_PADDING } from "@/shared/ui/group";
import { ScreenFooter } from "@/shared/ui/screen";
import { Text } from "@/shared/ui/text";
import { alpha, colors, radius, semantic } from "@/shared/ui/theme";
import { toast } from "@/shared/ui/toast";

export type PickedPhoto = { id: string; url: string };

const COLUMNS = 3;
const GAP = 4;

type Cell = { kind: "cover" } | { kind: "photo"; id: string; url: string; label: string };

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
  const { width } = useWindowDimensions();
  const size = (width - PAGE_PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS;
  const query = useInfiniteQuery(albumQueries.list(petId, null));
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;

  const photos: Cell[] = query.data
    ? albumItemsOf(query.data.pages).flatMap((item) =>
        item.photos.map((photo) => ({
          kind: "photo" as const,
          id: photo.id,
          url: photo.url,
          label: item.kindLabel,
        })),
      )
    : [];
  const empty = query.isSuccess && photos.length === 0 && !hasNextPage;

  const toggle = (photo: PickedPhoto) => {
    if (picked.some((p) => p.id === photo.id)) {
      setPicked(picked.filter((p) => p.id !== photo.id));
    } else if (picked.length >= HANDOVER_PHOTO_MAX) {
      toast(HANDOVER_PHOTO_LIMIT);
    } else {
      setPicked([...picked, photo]);
    }
  };

  const hint = (
    <Text variant="body-lg" weight="medium" color={colors.gray[700]} style={styles.hint}>
      {empty ? handoverPhotoEmptyHint(hasCover) : handoverPhotoPickHint(hasCover)}
    </Text>
  );

  return (
    <>
      {query.isError && !query.data ? (
        <View style={styles.body}>
          {hint}
          <AreaError message="사진을 불러오지 못했어요" onRetry={() => query.refetch()} />
        </View>
      ) : (
        <FlatList<Cell>
          data={hasCover ? [{ kind: "cover" }, ...photos] : photos}
          keyExtractor={(cell) => (cell.kind === "cover" ? "cover" : cell.id)}
          numColumns={COLUMNS}
          style={styles.list}
          contentContainerStyle={styles.body}
          columnWrapperStyle={{ gap: GAP }}
          ListHeaderComponent={hint}
          onEndReachedThreshold={1.5}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage();
          }}
          ListFooterComponent={
            query.isPending ? (
              <View style={styles.skeletons}>
                {Array.from({ length: 3 }, (_, i) => (
                  <Skeleton key={i} width={size} height={size} />
                ))}
              </View>
            ) : isFetchNextPageError ? (
              <AreaError message="사진을 불러오지 못했어요" onRetry={() => void fetchNextPage()} />
            ) : undefined
          }
          renderItem={({ item: cell }) => {
            if (cell.kind === "cover") {
              return (
                <View style={[styles.tile, { width: size, height: size }]}>
                  <PetPhoto src={coverUrl} rounded={radius.md} style={StyleSheet.absoluteFill} />
                  <Selected label="대표" />
                </View>
              );
            }
            const order = picked.findIndex((p) => p.id === cell.id) + 1;
            return (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: order > 0 }}
                accessibilityLabel={`${cell.label} 사진${order ? `, ${order}번째로 고름` : ""}`}
                onPress={() => toggle({ id: cell.id, url: cell.url })}
                style={[styles.tile, { width: size, height: size }]}
              >
                <AlbumImage petId={petId} src={cell.url} />
                {order ? <Selected label={String(order)} /> : <View style={styles.unpicked} />}
              </Pressable>
            );
          }}
        />
      )}
      <ScreenFooter style={styles.footer}>
        <Button size="xl" disabled={query.isPending} onPress={() => onDone(empty ? [] : picked)}>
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
      <View pointerEvents="none" style={styles.ring} />
      <View style={styles.badge}>
        <Text variant="body-xl" weight="semibold" color={colors.white}>
          {label}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  body: { gap: GAP, paddingHorizontal: PAGE_PADDING, paddingTop: 16, paddingBottom: 16 },
  hint: { marginBottom: 24 - GAP },
  skeletons: { flexDirection: "row", gap: GAP },
  footer: { paddingHorizontal: PAGE_PADDING },
  tile: { overflow: "hidden", borderRadius: radius.md, backgroundColor: colors.primary[100] },
  ring: {
    ...StyleSheet.absoluteFill,
    borderWidth: 3,
    borderColor: semantic.primary,
    borderRadius: radius.md,
  },
  badge: {
    position: "absolute",
    top: 8,
    right: 8,
    height: 24,
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: radius.full,
    backgroundColor: semantic.primary,
  },
  unpicked: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.white,
    backgroundColor: alpha(colors.gray[900], 0.2),
  },
});
