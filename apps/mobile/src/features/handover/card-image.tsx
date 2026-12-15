import { useState, type Ref } from "react";
import { Image, StyleSheet, View, type ViewInstance } from "react-native";
import type { HandoverActivePreview } from "@pabom/core/domain/handover";
import { lifeStageName } from "@pabom/core/domain/species";
import {
  handoverPetLine,
  handoverRoutinesLine,
  recordDaysLabel,
} from "@pabom/core/entities/handover";
import { formatMonthDayKo } from "@pabom/core/lib/date";
import { Text } from "@/shared/ui/text";
import { colors, semantic } from "@/shared/ui/theme";

/**
 * '이미지로 저장' 그림: 사진 · 이름 · 기본 정보 · 체크 리스트. 링크와 코드는 넣지 않는다.
 * 화면 밖에 그려 두고 저장할 때 찍는다
 */
export function CardImage({ card, ref }: { card: HandoverActivePreview; ref: Ref<ViewInstance> }) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const rows: [string, string][] = [
    ["생애 단계", lifeStageName(card.pet.lifeStageCode)],
    ["분양일", formatMonthDayKo(card.handoverDate)],
  ];
  if (card.routines) rows.push(["체크 리스트", handoverRoutinesLine(card.routines)]);
  if (card.recordDays > 0) {
    rows.push(["최근 기록", `${recordDaysLabel(card.recordDays)} · ${card.records.length}개`]);
  }

  return (
    <View
      ref={ref}
      collapsable={false}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.sheet}
    >
      {card.photoUrl && !photoFailed ? (
        <Image
          source={{ uri: card.photoUrl }}
          alt=""
          resizeMode="cover"
          onError={() => setPhotoFailed(true)}
          style={styles.photo}
        />
      ) : null}
      <View style={styles.body}>
        <Text variant="title-sm" numberOfLines={1}>
          {card.pet.name}
        </Text>
        <Text variant="body-lg" color={semantic.mutedForeground} numberOfLines={1}>
          {handoverPetLine(card.pet)}
        </Text>
        <View style={styles.rows}>
          {rows.map(([label, value]) => (
            <View key={label} style={styles.row}>
              <Text variant="body-lg" color={semantic.mutedForeground}>
                {label}
              </Text>
              <Text
                variant="body-lg"
                weight="semibold"
                align="right"
                numberOfLines={1}
                style={styles.value}
              >
                {value}
              </Text>
            </View>
          ))}
        </View>
        <Text variant="body-md" color={semantic.subtleForeground}>
          파봄 돌봄 카드
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    top: 0,
    left: -2000,
    width: 390,
    backgroundColor: colors.white,
  },
  photo: { width: 390, height: 300 },
  body: { gap: 4, padding: 24 },
  rows: { gap: 16, paddingVertical: 20 },
  row: { flexDirection: "row", gap: 12 },
  value: { flex: 1, minWidth: 0 },
});
