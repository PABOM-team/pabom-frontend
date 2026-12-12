import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { AlbumImage, albumItemsOf, albumQueries } from "@/entities/album";
import { HANDOVER_PHOTO_MAX } from "@pabom/core/domain/handover";
import { Button } from "@/shared/ui/button";
import { AreaError, Skeleton } from "@/shared/ui/display";
import { Sheet } from "@/shared/ui/sheet";
import { Text } from "@/shared/ui/text";
import { alpha, colors, radius, semantic, spacing } from "@/shared/ui/theme";
import { toast } from "@/shared/ui/toast";

export type PickedPhoto = { id: string; url: string };

const COLUMNS = 3;
const GAP = 5;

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
          style={{ flex: 1 }}
          onPress={() => {
            onChange(picked);
            onOpenChange(false);
          }}
        >
          {picked.length > 0 ? `${picked.length}장 고르기` : "사진은 넘기지 않기"}
        </Button>
      }
    >
      <PhotoGrid petId={petId} picked={picked} onToggle={toggle} />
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
  const { width } = useWindowDimensions();
  const size = Math.floor((width - spacing.gutter * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const query = useInfiniteQuery(albumQueries.list(petId, null));

  if (query.isPending) {
    return (
      <View style={styles.grid}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} width={size} height={size} />
        ))}
      </View>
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
      <View style={styles.grid}>
        {photos.map((photo) => {
          const order = picked.findIndex((p) => p.id === photo.id) + 1;
          return (
            <Pressable
              key={photo.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: order > 0 }}
              accessibilityLabel={`${photo.label} 사진${order ? `, ${order}번째로 고름` : ""}`}
              onPress={() => onToggle({ id: photo.id, url: photo.url })}
              style={[styles.tile, { width: size, height: size }]}
            >
              <AlbumImage petId={petId} src={photo.url} />
              {order ? <View style={styles.ring} /> : null}
              <View style={[styles.mark, order > 0 && { backgroundColor: semantic.primary }]}>
                {order ? (
                  <Text variant="body-md" weight="semibold" color={colors.white}>
                    {order}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {query.hasNextPage ? (
        <Button
          variant="secondary"
          size="lg"
          style={{ marginTop: 12 }}
          loading={query.isFetchingNextPage}
          onPress={() => query.fetchNextPage()}
        >
          사진 더 보기
        </Button>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
  tile: { overflow: "hidden", borderRadius: radius.lg, backgroundColor: colors.primary[100] },
  ring: {
    ...StyleSheet.absoluteFill,
    borderWidth: 3,
    borderColor: semantic.primary,
    borderRadius: radius.lg,
  },
  mark: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.white,
    backgroundColor: alpha(colors.gray[900], 0.2),
  },
});
