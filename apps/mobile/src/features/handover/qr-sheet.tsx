import { useMutation } from "@tanstack/react-query";
import { useRef } from "react";
import { StyleSheet, View, type ViewInstance } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { handoverFileName, handoverUntil } from "@pabom/core/entities/handover";
import { BottomSheet } from "@/shared/ui/bottom-sheet";
import { Button } from "@/shared/ui/button";
import { Text } from "@/shared/ui/text";
import { colors, radius, semantic, spacing } from "@/shared/ui/theme";
import { saveViewToAlbum } from "./share";

export type QrCard = { petName: string; url: string; expiresAt: string };

/** T01·T04 QR 로 보여주기. QR 에는 링크만 담는다 */
export function QrSheet({
  card,
  open,
  onOpenChange,
}: {
  card: QrCard;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const picture = useRef<ViewInstance>(null);
  const title = `${card.petName}의 인계 카드`;
  const save = useMutation({
    mutationFn: () =>
      saveViewToAlbum(
        picture,
        handoverFileName(card.petName, "qr"),
        `${card.petName}의 QR을 사진첩에 저장했어요`,
      ),
  });
  const close = () => onOpenChange(false);

  return (
    <BottomSheet
      open={open}
      onRequestClose={close}
      accessibilityLabel={`${title} QR`}
      style={{ backgroundColor: semantic.background }}
      contentStyle={styles.content}
    >
      <Text variant="title-xs" align="center" accessibilityRole="header">
        받는 분이 카메라로 찍으면 열려요
      </Text>
      {/* 저장하는 그림은 이 칸 그대로다 */}
      <View ref={picture} collapsable={false} style={styles.picture}>
        <Text variant="body-lg" color={semantic.mutedForeground} align="center">
          {title} · {handoverUntil(card.expiresAt)}
        </Text>
        <View style={styles.qr} accessible accessibilityLabel={`${title} QR 코드`}>
          <QRCode
            value={card.url}
            size={220}
            color={colors.gray[900]}
            backgroundColor={colors.white}
          />
        </View>
      </View>
      <Button variant="link" size="lg" loading={save.isPending} onPress={() => save.mutate()}>
        이미지로 저장
      </Button>
      <Button variant="secondary" size="xl" style={styles.close} onPress={close}>
        닫기
      </Button>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: "center", paddingHorizontal: spacing.gutter, paddingBottom: 8 },
  picture: {
    alignItems: "center",
    paddingTop: 6,
    paddingBottom: 24,
    paddingHorizontal: 24,
    backgroundColor: colors.white,
  },
  qr: {
    marginTop: 24,
    padding: 20,
    borderRadius: radius["2xl"],
    borderWidth: 1,
    borderColor: semantic.border,
    backgroundColor: colors.white,
  },
  close: { alignSelf: "stretch", marginTop: 20 },
});
