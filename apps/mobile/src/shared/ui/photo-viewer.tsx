import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Image, Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
  ScrollView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from "react-native-gesture-handler";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { XIcon } from "./icons";
import { SHEET_SETTLE } from "./motion";
import { Text } from "./text";
import { colors } from "./theme";

const MAX_SCALE = 4;
/** 이만큼 아래로 끌어 놓거나 빠르게 튕기면 닫는다 */
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 1000;
/** 끄는 만큼 바탕이 옅어지는 거리 */
const FADE_DISTANCE = 400;

const clamp = (value: number, min: number, max: number) => {
  "worklet";
  return Math.min(Math.max(value, min), max);
};

/**
 * 사진 크게 보기 (Figma 사진첩 ③-3 · U9). 검은 바탕에 사진만 원본 비율로, 옆으로 밀면 같은 기록의 다음 사진.
 * 두 손가락으로 확대하고, ✕ 또는 아래로 밀면 닫힌다. 아래에 어느 기록인지(title)와 메모
 */
export function PhotoViewer({
  open,
  onOpenChange,
  photos,
  initialIndex = 0,
  title,
  memo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  photos: { id: string; url: string }[];
  initialIndex?: number;
  /** 콩이 · 메모 · 10월 5일 (월) */
  title?: string;
  memo?: string | null;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);
  const [lastOpen, setLastOpen] = useState(open);
  /** 아래로 끈 거리 */
  const dismiss = useSharedValue(0);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setIndex(initialIndex);
      setZoomed(false);
    }
  }
  useEffect(() => {
    if (open) dismiss.set(0);
  }, [open, dismiss]);

  const close = () => onOpenChange(false);
  const fadeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dismiss.get(), [0, FADE_DISTANCE], [1, 0.2], "clamp"),
  }));

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}
    >
      <StatusBar style="light" />
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, fadeStyle]} />
        <Animated.View style={[styles.header, { marginTop: insets.top }, fadeStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            hitSlop={10}
            onPress={close}
          >
            <XIcon color={colors.white} />
          </Pressable>
          <Text variant="body-lg" color={colors.white} style={styles.counter}>
            {index + 1} / {photos.length}
          </Text>
          <View style={styles.headerSide} />
        </Animated.View>
        <ScrollView
          horizontal
          pagingEnabled
          scrollEnabled={!zoomed}
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: initialIndex * width, y: 0 }}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          style={styles.track}
        >
          {photos.map((photo, i) => (
            <ZoomablePhoto
              key={photo.id}
              uri={photo.url}
              width={width}
              active={i === index}
              zoomed={zoomed}
              dismiss={dismiss}
              onZoomChange={setZoomed}
              onDismiss={close}
            />
          ))}
        </ScrollView>
        <Animated.View
          style={[styles.footer, { paddingBottom: Math.max(34, insets.bottom) }, fadeStyle]}
        >
          {title ? (
            <Text variant="body-lg" weight="semibold" color={colors.white}>
              {title}
            </Text>
          ) : null}
          {memo ? (
            <Text variant="body-lg" color={colors.gray[400]}>
              {memo}
            </Text>
          ) : null}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/**
 * 한 장. 두 손가락으로 확대·축소, 확대한 채로 끌어 옮기고, 확대 전에는 아래로 끌어 닫는다.
 * 확대 전 옆으로 미는 동작은 바깥 가로 스크롤(다음 사진)에 맡긴다
 */
function ZoomablePhoto({
  uri,
  width,
  active,
  zoomed,
  dismiss,
  onZoomChange,
  onDismiss,
}: {
  uri: string;
  width: number;
  active: boolean;
  zoomed: boolean;
  dismiss: SharedValue<number>;
  onZoomChange: (zoomed: boolean) => void;
  onDismiss: () => void;
}) {
  const [height, setHeight] = useState(0);
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const start = useSharedValue({ scale: 1, x: 0, y: 0 });

  // 다른 장으로 넘어가면 확대를 푼다
  useEffect(() => {
    if (active) return;
    scale.set(1);
    x.set(0);
    y.set(0);
  }, [active, scale, x, y]);

  /** 확대한 사진이 칸 밖으로 빠져나가지 않게 */
  const bound = (value: number, nextScale: number, size: number) => {
    "worklet";
    const max = ((nextScale - 1) * size) / 2;
    return clamp(value, -max, max);
  };

  const pinch = usePinchGesture({
    onActivate: () => {
      "worklet";
      start.set({ scale: scale.get(), x: x.get(), y: y.get() });
    },
    onUpdate: (event) => {
      "worklet";
      const next = clamp(start.get().scale * event.scale, 1, MAX_SCALE);
      scale.set(next);
      x.set(bound(x.get(), next, width));
      y.set(bound(y.get(), next, height));
    },
    onDeactivate: () => {
      "worklet";
      const done = scale.get() <= 1.02;
      if (done) {
        scale.set(withTiming(1));
        x.set(withTiming(0));
        y.set(withTiming(0));
      }
      scheduleOnRN(onZoomChange, !done);
    },
  });

  const pan = usePanGesture(
    zoomed
      ? {
          maxPointers: 2,
          onActivate: () => {
            "worklet";
            start.set({ scale: scale.get(), x: x.get(), y: y.get() });
          },
          onUpdate: (event) => {
            "worklet";
            x.set(bound(start.get().x + event.translationX, scale.get(), width));
            y.set(bound(start.get().y + event.translationY, scale.get(), height));
          },
        }
      : {
          maxPointers: 1,
          // 아래로만 잡는다. 옆으로 밀면 실패해 다음 사진으로 넘어간다
          activeOffsetY: [-Number.MAX_SAFE_INTEGER, 10],
          failOffsetX: [-12, 12],
          onUpdate: (event) => {
            "worklet";
            dismiss.set(Math.max(0, event.translationY));
          },
          onDeactivate: (event) => {
            "worklet";
            if (dismiss.get() > DISMISS_DISTANCE || event.velocityY > DISMISS_VELOCITY) {
              scheduleOnRN(onDismiss);
              return;
            }
            dismiss.set(withSpring(0, SHEET_SETTLE));
          },
        },
  );

  const gesture = useSimultaneousGestures(pinch, pan);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { translateY: y.get() + (active ? dismiss.get() : 0) },
      { scale: scale.get() },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={[styles.page, { width }]}
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      >
        <Animated.View style={[styles.fill, imageStyle]}>
          <Image source={{ uri }} alt="" style={styles.fill} resizeMode="contain" />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backdrop: { backgroundColor: colors.black },
  header: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  headerSide: { width: 24, height: 24 },
  counter: { fontVariant: ["tabular-nums"] },
  track: { flex: 1 },
  page: { overflow: "hidden" },
  fill: { width: "100%", height: "100%" },
  footer: { gap: 2, paddingHorizontal: 18 },
});
