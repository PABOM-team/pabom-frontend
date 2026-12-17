import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { routineSummary } from "@/entities/routine";
import { TaskIcon } from "@/entities/task";
import { careItemValue, yesNo } from "@pabom/core/analytics/values";
import { track } from "@pabom/core/analytics/analytics";
import { routinesApi } from "@pabom/core/api/endpoints";
import { getErrorMessage } from "@pabom/core/api/errors";
import { invalidateCareData } from "@pabom/core/api/query-keys";
import { formatInterval, isFeedItem, RECORD_KIND_HINT } from "@pabom/core/domain/care";
import {
  FEED_INTERVAL_ASK,
  feedIntervalFromAnswer,
  feedIntervalSavedMessage,
  guidelineRange,
  ROUTINE_INTERVAL_MAX,
  ROUTINE_INTERVAL_MIN,
  type Routine,
  UNKNOWN_FEED_INTERVAL_DAYS,
} from "@pabom/core/domain/routine";
import { trackSaveFail } from "@/shared/lib/track-save-fail";
import { Button } from "@/shared/ui/button";
import { Badge, InfoBox } from "@/shared/ui/display";
import { Input, Switch } from "@/shared/ui/form";
import { Sheet, SheetLabel } from "@/shared/ui/sheet";
import { Text } from "@/shared/ui/text";
import { radius, semantic } from "@/shared/ui/theme";
import { toast } from "@/shared/ui/toast";

function useRoutineMutation() {
  const queryClient = useQueryClient();
  return {
    refresh: () => invalidateCareData(queryClient),
  };
}

/**
 * 체크 리스트 한 줄 (SCR-P03 할 일 줄): 할 일 아이콘 · 항목·주기·기록 방식 · 켜기/끄기.
 * 줄을 누르면 수정 창이 열린다 (Figma 줄 ON_CLICK → 수정 창). 꺼진 항목은 이름이 한 단계 옅다
 */
export function RoutineRow({
  routine,
  fallbackFoodName,
  onEdit,
}: {
  routine: Routine;
  /** 루틴 응답에 먹이 이름이 없을 때 보여 줄 가이드라인 기본 먹이 */
  fallbackFoodName?: string | null;
  onEdit: () => void;
}) {
  const { refresh } = useRoutineMutation();
  const label = routine.careItemName;
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => routinesApi.update(routine.id, { enabled }),
    onSuccess: (_, enabled) =>
      track("routine_toggle", {
        care_item: careItemValue(routine.careItem),
        enabled: yesNo(enabled),
      }),
    // 켜고 끈 결과는 스위치로 보이니 토스트는 실패할 때만 (C3-4)
    onError: (error) => {
      trackSaveFail("routine", "toggle", error, routine.careItem);
      toast(getErrorMessage(error, "저장하지 못했어요."));
    },
    onSettled: refresh,
  });
  const enabled = toggle.isPending ? Boolean(toggle.variables) : routine.enabled;

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} 수정`}
        onPress={onEdit}
        style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.6 }]}
      >
        <TaskIcon careItem={routine.careItem} kind={routine.recordKind} />
        <View style={styles.rowBody}>
          <View style={styles.rowTitle}>
            <Text
              variant="body-xl"
              weight="semibold"
              color={routine.enabled ? semantic.foreground : semantic.secondaryText}
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {label}
            </Text>
            {routine.customized ? <Badge tone="primary">내가 정한 주기</Badge> : null}
          </View>
          <Text variant="body-md" color={semantic.mutedForeground} numberOfLines={1}>
            {routineSummary(routine, fallbackFoodName)}
          </Text>
        </View>
      </Pressable>
      <Switch
        checked={enabled}
        accessibilityLabel={`${label} 켜기`}
        onChange={(on) => toggle.mutate(on)}
      />
    </View>
  );
}

/** 체크 리스트 항목 수정 창 (Figma P03 수정 창): 주기(1~365일) · 먹이 이름 · 기록 방식 안내 */
export function RoutineEditSheet({
  routine,
  onOpenChange,
}: {
  routine: Routine | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { refresh } = useRoutineMutation();
  const [shown, setShown] = useState<Routine | null>(null);
  // 지금 열려 있는 창이 값을 받아 온 항목. 닫히면 비워서, 같은 항목을 다시 열 때도
  // 저장·되돌리기 뒤의 최신 주기로 칸을 다시 채운다 (QA T03-04)
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [intervalText, setIntervalText] = useState("");
  const [food, setFood] = useState("");
  if (routine && routine.id !== openedId) {
    setOpenedId(routine.id);
    setShown(routine);
    setIntervalText(String(routine.intervalDays));
    setFood(routine.foodName ?? "");
  } else if (!routine && openedId !== null) {
    setOpenedId(null);
  }
  const current = routine ?? shown;
  const label = current?.careItemName ?? "";
  const feed = current ? isFeedItem(current.recordKind) : false;
  // 먹이 이름은 바꿨을 때만 보낸다. 백엔드가 foodName 을 받기 전(backend#64)에도 주기만 바꾸는 저장은 되게 한다
  const foodChanged = feed && food.trim() !== (current?.foodName ?? "");
  const days = Number(intervalText);
  const invalid =
    !Number.isInteger(days) || days < ROUTINE_INTERVAL_MIN || days > ROUTINE_INTERVAL_MAX;
  // 가이드라인 범위 안내 (v1.2 P03). 직접 바꾼 주기·한 값뿐인 범위는 숨긴다
  const range = current ? guidelineRange(current) : null;
  const outOfRange = range !== null && !invalid && (days < range.min || days > range.max);

  const save = useMutation({
    mutationFn: () =>
      routinesApi.update(current!.id, {
        intervalDays: days,
        foodName: foodChanged ? food.trim() || null : undefined,
      }),
    onSuccess: () => {
      if (current) {
        const care_item = careItemValue(current.careItem);
        if (days !== current.intervalDays) {
          track("routine_edit", { care_item, field: "interval", interval_days: days });
        }
        // 먹이 이름은 보내지 않는다
        if (foodChanged) track("routine_edit", { care_item, field: "food" });
      }
      onOpenChange(false);
    },
    onError: (error) => {
      trackSaveFail("routine", "interval", error, current?.careItem);
      toast(getErrorMessage(error, "저장하지 못했어요."));
    },
    onSettled: refresh,
  });

  /** 직접 바꾼 주기를 가이드라인 기준값으로 되돌린다 (POST /routines/{id}/reset) */
  const reset = useMutation({
    mutationFn: () => routinesApi.reset(current!.id),
    onSuccess: (next) => {
      track("routine_reset", { care_item: careItemValue(next.careItem) });
      onOpenChange(false);
      toast(`가이드라인 주기(${formatInterval(next.intervalDays)})로 되돌렸어요`);
    },
    onError: (error) => {
      trackSaveFail("routine", "reset", error, current?.careItem);
      toast(getErrorMessage(error, "되돌리지 못했어요."));
    },
    onSettled: refresh,
  });
  const pending = save.isPending || reset.isPending;

  return (
    <Sheet
      open={Boolean(routine)}
      onOpenChange={onOpenChange}
      title={`${label} 수정`}
      footer={
        <Button
          size="xl"
          style={{ flex: 1 }}
          disabled={invalid || pending}
          onPress={() => save.mutate()}
        >
          저장
        </Button>
      }
    >
      <SheetLabel first>주기</SheetLabel>
      <Input
        inputMode="numeric"
        keyboardType="number-pad"
        maxLength={3}
        suffix="일마다"
        value={intervalText}
        invalid={intervalText !== "" && invalid}
        onChangeText={(text) => setIntervalText(text.replace(/[^0-9]/g, "").slice(0, 3))}
      />
      {range ? (
        <Text
          variant="body-md"
          color={outOfRange ? semantic.primary : semantic.mutedForeground}
          style={{ marginTop: 6 }}
        >
          {outOfRange ? "가이드라인 범위 밖 · " : ""}가이드라인 범위: {range.min}~{range.max}일
        </Text>
      ) : null}
      {/* 직접 바꾼 주기면 '내가 정한 주기' 표시와 되돌리기 링크 (Figma 수정 창 · 급여 · 내가 정한 주기) */}
      {current?.customized ? (
        <>
          <Text variant="body-md" color={semantic.primary} style={{ marginTop: 6 }}>
            내가 정한 주기
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={pending}
            hitSlop={8}
            onPress={() => reset.mutate()}
            style={({ pressed }) => [styles.reset, pressed && { opacity: 0.6 }]}
          >
            <Text variant="body-lg" weight="medium" color={semantic.primary}>
              가이드라인 주기로 되돌리기
            </Text>
          </Pressable>
        </>
      ) : null}
      {feed ? (
        <>
          <SheetLabel>먹이 이름</SheetLabel>
          <Input maxLength={20} placeholder="예: 인공 사료" value={food} onChangeText={setFood} />
        </>
      ) : null}
      {current ? (
        <InfoBox
          style={{ marginTop: 16 }}
        >{`기록 방식 · ${RECORD_KIND_HINT[current.recordKind]}`}</InfoBox>
      ) : null}
    </Sheet>
  );
}

/**
 * 단계 확인 전 개체의 급여 주기 질문 (P03).
 * 숫자를 넣으면 그 주기(내가 정한 주기), 비우고 저장하면 매일로 잡는다.
 */
export function FeedIntervalAsk({ routine }: { routine: Routine }) {
  const { refresh } = useRoutineMutation();
  const [text, setText] = useState(routine.customized ? String(routine.intervalDays) : "");
  const days = feedIntervalFromAnswer(text);

  const save = useMutation({
    mutationFn: async (next: number) => {
      let current = routine;
      // 모름(매일)이면 직접 정한 주기를 먼저 가이드라인으로 되돌려 '내가 정한 주기' 표시를 남기지 않는다
      if (next === UNKNOWN_FEED_INTERVAL_DAYS && current.customized) {
        current = await routinesApi.reset(current.id);
      }
      // 이미 그 주기면 다시 저장하지 않는다
      if (next !== current.intervalDays)
        await routinesApi.update(current.id, { intervalDays: next });
      return next;
    },
    onSuccess: (next) => {
      track("routine_edit", {
        care_item: careItemValue(routine.careItem),
        field: "interval",
        interval_days: next,
      });
      toast(feedIntervalSavedMessage(routine.careItemName, next));
    },
    onError: (error) => {
      trackSaveFail("routine", "interval", error, routine.careItem);
      toast(getErrorMessage(error, "저장하지 못했어요."));
    },
    onSettled: refresh,
  });

  return (
    <View style={styles.ask}>
      <Text variant="body-xl" weight="bold">
        {FEED_INTERVAL_ASK.title}
      </Text>
      <View style={styles.askRow}>
        <Input
          accessibilityLabel={FEED_INTERVAL_ASK.title}
          inputMode="numeric"
          keyboardType="number-pad"
          maxLength={3}
          containerStyle={{ width: 140 }}
          suffix="일마다"
          placeholder="모름"
          value={text}
          invalid={days === null}
          onChangeText={(next) => setText(next.replace(/[^0-9]/g, "").slice(0, 3))}
        />
        <Button
          size="md"
          disabled={days === null || save.isPending}
          onPress={() => days !== null && save.mutate(days)}
        >
          저장
        </Button>
      </View>
      <Text variant="body-md" color={semantic.secondaryText} style={{ marginTop: 6 }}>
        {FEED_INTERVAL_ASK.hint}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ask: {
    borderRadius: radius["2xl"],
    backgroundColor: semantic.primarySoft,
    padding: 14,
  },
  askRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowMain: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { flexDirection: "row", alignItems: "center", gap: 6 },
  reset: { alignSelf: "flex-start", marginTop: 6 },
});
