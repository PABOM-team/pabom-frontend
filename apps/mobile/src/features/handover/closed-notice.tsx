import type { Href } from "expo-router";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Button } from "@/shared/ui/button";
import { ExclamationCircleIcon } from "@/shared/ui/icons";
import { ScreenCenter } from "@/shared/ui/screen";
import { Text } from "@/shared/ui/text";
import { colors, radius, semantic } from "@/shared/ui/theme";

/** 열 수 없는 카드의 안내 (만료 · 취소 · 이미 등록 · 없는 링크) */
export function ClosedNotice({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: { label: string; href: Href };
}) {
  return (
    <ScreenCenter style={styles.center}>
      <View style={styles.icon}>
        <ExclamationCircleIcon size={32} color={semantic.mutedForeground} />
      </View>
      <Text variant="title-sm" align="center" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text
        variant="body-lg"
        align="center"
        color={semantic.mutedForeground}
        style={{ marginTop: 10 }}
      >
        {body}
      </Text>
      <Button
        variant="white"
        size="lg"
        style={styles.action}
        onPress={() => router.replace(action.href)}
      >
        {action.label}
      </Button>
    </ScreenCenter>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", paddingHorizontal: 24, paddingBottom: 64 },
  icon: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: colors.gray[200],
  },
  title: { marginTop: 20 },
  action: { width: 216, marginTop: 28 },
});
