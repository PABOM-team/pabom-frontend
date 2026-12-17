import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { track } from "@pabom/core/analytics/analytics";
import { createRegisterTracker } from "@pabom/core/analytics/register-tracker";
import { failReason, yesNo } from "@pabom/core/analytics/values";
import { newRequestId } from "@pabom/core/api/adapters";
import { handoverApi } from "@pabom/core/api/endpoints";
import {
  getApiError,
  getErrorMessage,
  getFieldErrors,
  isOfflineError,
} from "@pabom/core/api/errors";
import { invalidateCareData, queryKeys } from "@pabom/core/api/query-keys";
import {
  acceptDraftOf,
  createRequestIds,
  toHandoverAccept,
  type HandoverActivePreview,
} from "@pabom/core/domain/handover";
import { isKnownStage, LIFE_STAGE_CHOICES } from "@pabom/core/domain/species";
import { handoverPetLine, isHandoverStatusChanged } from "@pabom/core/entities/handover";
import { todayYmd } from "@pabom/core/lib/date";
import { josa } from "@pabom/core/lib/josa";
import { trackSaveFail } from "@/shared/lib/track-save-fail";
import { Button } from "@/shared/ui/button";
import { DateField } from "@/shared/ui/calendar";
import { ChipGroup } from "@/shared/ui/chip";
import { Field, Input, Switch } from "@/shared/ui/form";
import { Group, GroupRow, PAGE_PADDING, RowText } from "@/shared/ui/group";
import { ScreenBody, ScreenFooter } from "@/shared/ui/screen";
import { Text } from "@/shared/ui/text";
import { colors, radius, semantic } from "@/shared/ui/theme";
import { toast } from "@/shared/ui/toast";

/** SCR-T03 인계 카드로 등록하기. 카드 내용을 미리 채우고 고친 뒤 등록한다 */
export function AcceptHandoverForm({ code, card }: { code: string; card: HandoverActivePreview }) {
  const queryClient = useQueryClient();
  const [today] = useState(todayYmd);
  const [original] = useState(() => acceptDraftOf(card, today));
  const [draft, setDraft] = useState(original);
  const [nameError, setNameError] = useState<string | null>(null);
  const [requestIdOf] = useState(() => createRequestIds(newRequestId));
  const [tracker] = useState(() => createRegisterTracker("handover", "basic"));
  const patch = (p: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...p }));
  const routineCount = card.routines?.length ?? 0;
  const dirty = JSON.stringify(draft) !== JSON.stringify(original);

  useEffect(() => {
    tracker.mount();
    return () => tracker.unmount();
  }, [tracker]);
  useEffect(() => tracker.dirty(dirty), [tracker, dirty]);

  const accept = useMutation({
    mutationFn: () => {
      const body = toHandoverAccept(draft, card.pet);
      return handoverApi.accept(code, requestIdOf(body), body);
    },
    onSuccess: async ({ pet, routinesImported }) => {
      const stageKnown = isKnownStage(pet.lifeStageCode);
      track("handover_accept", { import_routines: yesNo(routinesImported) });
      tracker.complete({
        species: pet.speciesId,
        stage_known: yesNo(stageKnown),
        has_photo: yesNo(Boolean(pet.photoUrl)),
        has_weight: "no",
      });
      await invalidateCareData(queryClient);
      // 뒤로 가면 이미 쓴 카드가 아니라 홈이 나오게 쌓인 화면을 비운다
      if (router.canDismiss()) router.dismissAll();
      router.replace("/home");
      // 단계를 모르고 체크 리스트도 안 가져왔으면 보여 줄 일정이 없어 개체 상세로 간다
      if (routinesImported || stageKnown) {
        router.push({
          pathname: "/pets/[petId]/routines",
          params: { petId: pet.id, from: "register" },
        });
      } else {
        router.push({ pathname: "/pets/[petId]", params: { petId: pet.id } });
      }
      toast(`${josa(pet.name, "을/를")} 등록했어요`);
    },
    onError: (error) => {
      trackSaveFail("handover", "accept", error);
      tracker.fail(failReason({ code: getApiError(error)?.code, offline: isOfflineError(error) }));
      const fields = getFieldErrors(error);
      if (fields.name) setNameError(fields.name);
      toast(getErrorMessage(error, "등록하지 못했어요."));
      // 그 사이 취소됐거나 다른 사람이 썼으면 다시 불러와 안내 화면으로 바꾼다
      if (isHandoverStatusChanged(error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.handoverPreview(code) });
      }
    },
  });

  return (
    <>
      <ScreenBody flush gap={22} contentStyle={{ paddingHorizontal: PAGE_PADDING }}>
        <Text variant="body-lg" color={semantic.mutedForeground}>
          카드 내용을 미리 채웠어요. 확인하고 필요하면 고쳐 주세요.
        </Text>
        <Field label="이름" error={nameError}>
          <Input
            accessibilityLabel="이름"
            maxLength={20}
            value={draft.name}
            invalid={Boolean(nameError)}
            onChangeText={(name) => {
              setNameError(null);
              patch({ name });
            }}
          />
        </Field>
        <Field label="종 · 모프">
          <View style={styles.fixed}>
            <Text variant="body-xl" color={semantic.mutedForeground}>
              {handoverPetLine(card.pet)}
            </Text>
          </View>
        </Field>
        <Field label="부화일 (선택)">
          <DateField
            title="부화일"
            placeholder="모르면 비워 두세요"
            value={draft.hatchedOn}
            max={today}
            onChange={(hatchedOn) => patch({ hatchedOn })}
          />
        </Field>
        <Field label="생애 단계" hint="인계 카드에 적힌 단계예요. 다르면 바꿔 주세요.">
          <ChipGroup
            label="생애 단계"
            options={LIFE_STAGE_CHOICES}
            value={draft.lifeStageCode}
            onChange={(lifeStageCode) => lifeStageCode && patch({ lifeStageCode })}
          />
        </Field>
        <Field label="분양받은 날">
          <DateField
            title="분양받은 날"
            value={draft.acquiredOn}
            max={today}
            onChange={(acquiredOn) => patch({ acquiredOn })}
          />
        </Field>
        {routineCount > 0 ? (
          <Group>
            <GroupRow>
              <RowText
                title="체크 리스트도 가져오기"
                description={`항목 ${routineCount}개 · 다음 예정일은 오늘 기준으로 다시 계산해요`}
              />
              <Switch
                accessibilityLabel="체크 리스트도 가져오기"
                checked={draft.importRoutines}
                onChange={(importRoutines) => patch({ importRoutines })}
              />
            </GroupRow>
          </Group>
        ) : null}
        <Text variant="body-md" color={semantic.mutedForeground}>
          양수 신고는 직접 해 주세요.
        </Text>
      </ScreenBody>
      <ScreenFooter style={{ paddingHorizontal: PAGE_PADDING }}>
        <Button
          size="xl"
          disabled={!draft.name.trim() || accept.isSuccess}
          loading={accept.isPending}
          onPress={() => accept.mutate()}
        >
          등록하기
        </Button>
      </ScreenFooter>
    </>
  );
}

const styles = StyleSheet.create({
  fixed: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.gray[200],
  },
});
