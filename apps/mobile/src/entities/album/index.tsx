import { useQueryClient } from "@tanstack/react-query";
import { Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { refreshAlbumPhotos } from "@pabom/core/entities/album";
import type { AlbumItem } from "@pabom/core/domain/album";
import { colors, radius } from "@/shared/ui/theme";

// 조회·표시 로직은 웹·앱이 함께 쓰는 @pabom/core 에 있다. 여기는 앱 UI만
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

/** 사진첩 경로 (웹 albumHref 와 같은 주소). 종류(kind)·시작 칸(item)은 주소에 둔다 */
export function albumHref(petId: string, query: { kind?: string | null; item?: string } = {}) {
  const kind = query.kind ? { kind: query.kind } : {};
  return query.item
    ? ({
        pathname: "/pets/[petId]/album/feed",
        params: { petId, ...kind, item: query.item },
      } as const)
    : ({ pathname: "/pets/[petId]/album", params: { petId, ...kind } } as const);
}

/**
 * 사진첩 사진. 10분짜리 주소라 못 그리면 사진첩 API 를 다시 불러 새 주소를 받는다 (IA 05).
 * 원본 비율로 올라오므로 칸에서는 가운데 기준으로 채운다 (Figma '사진 비율')
 */
export function AlbumImage({ petId, src }: { petId: string; src: string }) {
  const queryClient = useQueryClient();
  return (
    <Image
      source={{ uri: src }}
      alt=""
      resizeMode="cover"
      onError={() => refreshAlbumPhotos(queryClient, petId)}
      style={styles.fill}
    />
  );
}

/** 여러 장 표시 (Figma 16px: 겹친 네모 두 개) */
export function MultiPhotoMark({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.mark, style]} accessibilityElementsHidden pointerEvents="none">
      <View style={[styles.markSquare, styles.markBack]} />
      <View style={[styles.markSquare, styles.markFront]} />
    </View>
  );
}

/** ② 격자 한 칸 (1:1). 사진이 여러 장인 기록은 오른쪽 위에 겹침 표시 */
export function AlbumTile({
  petId,
  item,
  size,
  onPress,
}: {
  petId: string;
  item: AlbumItem;
  size: number;
  onPress: () => void;
}) {
  const photo = item.photos[0];
  const many = item.photos.length > 1;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.kindLabel} 사진${many ? ` ${item.photos.length}장` : ""} 보기`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { width: size, height: size },
        pressed && styles.pressed,
      ]}
    >
      {photo ? <AlbumImage petId={petId} src={photo.url} /> : null}
      {many ? <MultiPhotoMark style={styles.tileMark} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { width: "100%", height: "100%" },
  mark: { width: 16, height: 16 },
  markSquare: { position: "absolute", width: 11, height: 11, borderRadius: 3 },
  markBack: { top: 0, left: 5, borderWidth: 1.5, borderColor: colors.white },
  markFront: { top: 5, left: 0, backgroundColor: colors.white },
  tile: { overflow: "hidden", borderRadius: radius.lg, backgroundColor: colors.primary[100] },
  tileMark: { position: "absolute", top: 8, right: 8 },
  pressed: { opacity: 0.8 },
});
