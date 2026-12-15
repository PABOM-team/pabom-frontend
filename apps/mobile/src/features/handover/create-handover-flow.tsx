import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useNavigation } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { BackHandler, Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { PetPhoto, petSpeciesLine } from "@/entities/pet";
import { track } from "@pabom/core/analytics/analytics";
import { createHandoverTracker } from "@pabom/core/analytics/handover-tracker";
import { yesNo } from "@pabom/core/analytics/values";
import { newRequestId } from "@pabom/core/api/adapters";
import { handoverApi } from "@pabom/core/api/endpoints";
import { queryKeys } from "@pabom/core/api/query-keys";
import {
  createRequestIds,
  HANDOVER_RECORD_DAYS,
  HANDOVER_RECORD_DAYS_NONE,
  HANDOVER_VALID_DAYS,
  toHandoverCreate,
  type HandoverCreated,
  type HandoverRecordDays,
} from "@pabom/core/domain/handover";
import type { Pet } from "@pabom/core/domain/pet";
import type { Routine } from "@pabom/core/domain/routine";
import { lifeStageName } from "@pabom/core/domain/species";
import {
  countRecordsWithin,
  expiryIfCreatedOn,
  HANDOVER_ALWAYS_LINE,
  handoverCreateError,
  handoverPhotoLine,
  handoverQueries,
  handoverRoutinesLine,
  handoverScopeLine,
  handoverUntil,
  recordDaysLabel,
} from "@pabom/core/entities/handover";
import { formatMonthDayKo, todayYmd } from "@pabom/core/lib/date";
import { goBack } from "@/shared/lib/navigation";
import { trackSaveFail } from "@/shared/lib/track-save-fail";
import { Button } from "@/shared/ui/button";
import { ChipGroup } from "@/shared/ui/chip";
import { InfoBox, StepProgress } from "@/shared/ui/display";
import { Switch } from "@/shared/ui/form";
import {
  Group,
  GroupRow,
  PAGE_PADDING,
  RoundThumb,
  RowText,
  SectionLabel,
} from "@/shared/ui/group";
import { CheckIcon, XIcon } from "@/shared/ui/icons";
import { Screen, ScreenBody, ScreenFooter } from "@/shared/ui/screen";
import { Text } from "@/shared/ui/text";
import { colors, radius, semantic } from "@/shared/ui/theme";
import { toast } from "@/shared/ui/toast";
import { IconButton, TopBar } from "@/shared/ui/top-bar";
import { FooterNote } from "./handover-footer";
import { PhotoPickerStep, type PickedPhoto } from "./photo-picker-step";
import { QrSheet } from "./qr-sheet";
import { shareLink } from "./share";

type Draft = {
  handoverDate: string;
  routines: boolean;
  recordDays: HandoverRecordDays;
  photos: PickedPhoto[];
  nickname: boolean;
};

type Step = "scope" | "photos" | "preview";

/** SCR-T01 인계 카드 만들기: 고르기(· 사진 고르기) → 받는 분에게 보이는 모습 → 공유 */
export function CreateHandoverFlow({ pet, routines }: { pet: Pet; routines: Routine[] }) {
  const queryClient = useQueryClient();
  const navigation = useNavigation();
  const [today] = useState(todayYmd);
  const [step, setStep] = useState<Step>("scope");
  const [created, setCreated] = useState<HandoverCreated | null>(null);
  const [draft, setDraft] = useState<Draft>(() => ({
    handoverDate: today,
    routines: routines.length > 0,
    recordDays: HANDOVER_RECORD_DAYS_NONE,
    photos: [],
    nickname: false,
  }));
  const [requestIdOf] = useState(() => createRequestIds(newRequestId));
  const [handoverTracker] = useState(createHandoverTracker);

  useEffect(() => {
    handoverTracker.mount();
    return () => handoverTracker.unmount();
  }, [handoverTracker]);

  const goTo = (next: Step) => {
    if (next !== "photos") handoverTracker.step(next);
    setStep(next);
  };
  const leave = () => goBack({ pathname: "/pets/[petId]", params: { petId: pet.id } });
  /** Figma: X 를 누르면 개체 상세로 디졸브 0.2초 */
  const dissolve = () => {
    navigation.setOptions({ animation: "fade", animationDuration: 200 });
    leave();
  };

  // 안드로이드 뒤로 가기는 사진 고르기·미리보기에서 화면을 나가지 않고 앞 단계로
  const atPreview = step !== "scope" && !created;
  useEffect(() => {
    if (!atPreview) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      handoverTracker.step("scope");
      setStep("scope");
      return true;
    });
    return () => back.remove();
  }, [atPreview, handoverTracker]);

  const create = useMutation({
    mutationFn: () => {
      const body = toHandoverCreate(pet.id, { ...draft, photoIds: draft.photos.map((p) => p.id) });
      return handoverApi.create(requestIdOf(body), body);
    },
    onSuccess: (card) => {
      handoverTracker.complete({
        record_days: draft.recordDays,
        photo_count: draft.photos.length,
        has_routines: yesNo(draft.routines),
        has_nickname: yesNo(draft.nickname),
      });
      setCreated(card);
      void queryClient.invalidateQueries({ queryKey: queryKeys.handoverCards });
    },
    onError: (error) => {
      trackSaveFail("handover", "create", error);
      toast(handoverCreateError(error));
    },
  });

  if (created) return <CreatedView pet={pet} draft={draft} card={created} onClose={dissolve} />;

  return (
    <Screen>
      <TopBar
        title={step === "photos" ? "사진 고르기" : "인계 카드 만들기"}
        onLeading={step === "scope" ? leave : () => goTo("scope")}
        trailing={
          <IconButton accessibilityLabel="닫기" onPress={dissolve}>
            <XIcon />
          </IconButton>
        }
      />
      <StepProgress
        step={step === "preview" ? 2 : 1}
        total={2}
        label={step === "preview" ? "미리보기" : "넘길 정보"}
        style={styles.progress}
      />
      {step === "photos" ? (
        <PhotoPickerStep
          petId={pet.id}
          coverUrl={pet.photoUrl}
          value={draft.photos}
          onDone={(photos) => {
            setDraft((d) => ({ ...d, photos }));
            setStep("scope");
          }}
        />
      ) : step === "scope" ? (
        <ScopeStep
          pet={pet}
          routines={routines}
          today={today}
          draft={draft}
          onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
          onPickPhotos={() => goTo("photos")}
          onNext={() => goTo("preview")}
        />
      ) : (
        <PreviewStep
          pet={pet}
          routines={routines}
          today={today}
          draft={draft}
          pending={create.isPending}
          onCreate={() => create.mutate()}
        />
      )}
    </Screen>
  );
}

function StepTitle({ title, description }: { title: string; description: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Text variant="title-sm" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body-lg" color={semantic.mutedForeground}>
        {description}
      </Text>
    </View>
  );
}

function ScopeStep({
  pet,
  routines,
  today,
  draft,
  onChange,
  onPickPhotos,
  onNext,
}: {
  pet: Pet;
  routines: Routine[];
  today: string;
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  onPickPhotos: () => void;
  onNext: () => void;
}) {
  const times = useQuery(handoverQueries.recordTimes(pet.id, today));
  const count = times.data ? countRecordsWithin(times.data, draft.recordDays, today) : null;
  // '넘기지 않음'이면 기록이 없어도 만들 수 있다. 기간을 골랐는데 그 안에 기록이 없으면 막는다
  const sharesRecords = draft.recordDays !== HANDOVER_RECORD_DAYS_NONE;

  return (
    <>
      <ScreenBody flush gap={12} contentStyle={styles.body}>
        <StepTitle
          title={`${pet.name}의 어떤 정보를\n넘길까요?`}
          description={`받는 분은 링크로 ${HANDOVER_VALID_DAYS}일 동안 볼 수 있어요`}
        />
        <Group style={{ marginTop: 8 }}>
          <GroupRow>
            <View style={styles.always}>
              <Text variant="body-md" weight="medium" color={semantic.subtleForeground}>
                항상 넘어가요
              </Text>
              <Text variant="body-lg" weight="semibold" color={colors.gray[700]}>
                {HANDOVER_ALWAYS_LINE}
              </Text>
            </View>
          </GroupRow>
        </Group>

        <SectionLabel inGap>골라서 넘겨요</SectionLabel>
        <Group>
          <SwitchRow
            title="체크 리스트"
            description={handoverRoutinesLine(routines)}
            checked={draft.routines}
            disabled={routines.length === 0}
            onChange={(on) => onChange({ routines: on })}
          />
          <SwitchRow
            divider
            title="사진"
            description={
              draft.photos.length > 0 ? (
                <Pressable accessibilityRole="button" hitSlop={8} onPress={onPickPhotos}>
                  <Text variant="body-md" color={semantic.mutedForeground}>
                    {handoverPhotoLine(draft.photos.length, Boolean(pet.photoUrl))}
                  </Text>
                </Pressable>
              ) : (
                handoverPhotoLine(0, Boolean(pet.photoUrl))
              )
            }
            checked={draft.photos.length > 0}
            onChange={(on) => (on ? onPickPhotos() : onChange({ photos: [] }))}
          />
          <SwitchRow
            divider
            title="내 닉네임"
            description="받는 분이 보낸 사람을 알 수 있어요"
            checked={draft.nickname}
            onChange={(on) => onChange({ nickname: on })}
          />
        </Group>

        <SectionLabel inGap>최근 기록</SectionLabel>
        <ChipGroup
          label="최근 기록"
          options={HANDOVER_RECORD_DAYS.map((days) => ({
            value: days,
            label: recordDaysLabel(days),
          }))}
          value={draft.recordDays}
          onChange={(recordDays) => recordDays !== null && onChange({ recordDays })}
        />
      </ScreenBody>
      <ScreenFooter style={styles.footer}>
        <Button
          size="xl"
          disabled={sharesRecords && (count === 0 || times.isPending)}
          onPress={onNext}
        >
          다음
        </Button>
      </ScreenFooter>
    </>
  );
}

function SwitchRow({
  title,
  description,
  checked,
  disabled,
  divider,
  onChange,
}: {
  title: string;
  description: ReactNode;
  checked: boolean;
  disabled?: boolean;
  divider?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <GroupRow divider={divider}>
      <RowText title={title} description={description} />
      <Switch
        accessibilityLabel={title}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
    </GroupRow>
  );
}

function PreviewStep({
  pet,
  routines,
  today,
  draft,
  pending,
  onCreate,
}: {
  pet: Pet;
  routines: Routine[];
  today: string;
  draft: Draft;
  pending: boolean;
  onCreate: () => void;
}) {
  const { data: cards } = useQuery(handoverQueries.list());
  const replaces = cards?.some((card) => card.petId === pet.id && card.status === "ACTIVE");
  const times = useQuery(handoverQueries.recordTimes(pet.id, today));
  const count = times.data ? countRecordsWithin(times.data, draft.recordDays, today) : null;
  const rows: { label: string; value: string; muted?: boolean }[] = [
    { label: "분양일", value: formatMonthDayKo(draft.handoverDate) },
    {
      label: "체크 리스트",
      value: draft.routines ? handoverRoutinesLine(routines) : "넘기지 않아요",
      muted: !draft.routines,
    },
    draft.recordDays === HANDOVER_RECORD_DAYS_NONE
      ? { label: "최근 기록", value: "넘기지 않아요", muted: true }
      : {
          label: "최근 기록",
          value: `${recordDaysLabel(draft.recordDays)}${count === null ? "" : ` · ${count}개`}`,
        },
    {
      label: "사진",
      value: draft.photos.length > 0 ? `${draft.photos.length}장` : "넘기지 않아요",
      muted: draft.photos.length === 0,
    },
    {
      label: "보낸 사람",
      value: draft.nickname ? "내 닉네임이 보여요" : "보이지 않아요",
      muted: !draft.nickname,
    },
  ];

  return (
    <>
      <ScreenBody flush gap={16} contentStyle={styles.body}>
        <StepTitle
          title={"받는 분에게\n이렇게 보여요"}
          description="링크를 받은 사람만 볼 수 있어요"
        />
        <View style={styles.card}>
          <PetPhoto src={pet.photoUrl} rounded={0} style={styles.cardPhoto} />
          <View style={styles.cardBody}>
            <Text variant="title-xs">{pet.name}</Text>
            <Text variant="body-lg" color={semantic.mutedForeground} style={{ marginTop: 4 }}>
              {petSpeciesLine(pet)} · {lifeStageName(pet.lifeStageCode)}
            </Text>
            <View style={styles.rows}>
              {rows.map((row) => (
                <View key={row.label} style={styles.row}>
                  <Text variant="body-lg" color={semantic.mutedForeground}>
                    {row.label}
                  </Text>
                  <Text
                    variant="body-lg"
                    weight="semibold"
                    align="right"
                    color={row.muted ? semantic.subtleForeground : semantic.foreground}
                    style={styles.grow}
                  >
                    {row.value}
                  </Text>
                </View>
              ))}
            </View>
            {draft.photos.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
                style={{ marginTop: 4 }}
              >
                {draft.photos.map((photo) => (
                  <Image key={photo.id} source={{ uri: photo.url }} alt="" style={styles.photo} />
                ))}
              </ScrollView>
            ) : null}
          </View>
        </View>
        {replaces ? (
          <InfoBox>{`새로 만들면 먼저 보낸 ${pet.name}의 카드는 더 이상 열리지 않아요.`}</InfoBox>
        ) : null}
      </ScreenBody>
      <ScreenFooter style={styles.footer}>
        <FooterNote>
          만들면 {expiryIfCreatedOn(today)}까지 열 수 있어요 · 언제든 링크를 끌 수 있어요
        </FooterNote>
        <Button size="xl" loading={pending} onPress={onCreate}>
          이대로 만들기
        </Button>
      </ScreenFooter>
    </>
  );
}

function CreatedView({
  pet,
  draft,
  card,
  onClose,
}: {
  pet: Pet;
  draft: Draft;
  card: HandoverCreated;
  onClose: () => void;
}) {
  const [qrOpen, setQrOpen] = useState(false);
  return (
    <Screen>
      <TopBar
        leading="none"
        title=""
        trailing={
          <IconButton accessibilityLabel="닫기" onPress={onClose}>
            <XIcon />
          </IconButton>
        }
      />
      <ScreenBody flush contentStyle={styles.created}>
        <View style={styles.check}>
          <CheckIcon size={32} color={semantic.primaryForeground} />
        </View>
        <Text variant="title-sm" align="center" accessibilityRole="header">
          {`${pet.name}의 인계 카드를\n만들었어요`}
        </Text>
        <Text
          variant="body-lg"
          align="center"
          color={semantic.mutedForeground}
          style={{ marginTop: 8 }}
        >
          {handoverUntil(card.expiresAt)} 열 수 있어요
        </Text>
        <Group style={styles.createdCard}>
          <GroupRow>
            <RoundThumb src={pet.photoUrl} />
            <RowText
              title={pet.name}
              description={handoverScopeLine({
                routines: draft.routines,
                recordDays: draft.recordDays,
                photoCount: draft.photos.length,
                nickname: draft.nickname,
              })}
            />
          </GroupRow>
        </Group>
        <Button
          variant="link"
          size="lg"
          style={{ marginTop: 12 }}
          onPress={() => router.replace("/settings/handover-cards")}
        >
          보낸 카드 보기
        </Button>
      </ScreenBody>
      <ScreenFooter style={styles.footer}>
        <Button size="xl" onPress={() => void shareLink(card.url, pet.name)}>
          공유하기
        </Button>
        <Button
          variant="ghost"
          size="xl"
          onPress={() => {
            track("handover_share", { via: "qr" });
            setQrOpen(true);
          }}
        >
          QR로 보여주기
        </Button>
      </ScreenFooter>
      <QrSheet
        card={{ petName: pet.name, url: card.url, expiresAt: card.expiresAt }}
        open={qrOpen}
        onOpenChange={setQrOpen}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  progress: { paddingHorizontal: PAGE_PADDING, paddingTop: 4, paddingBottom: 8 },
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: 12 },
  always: { flex: 1, gap: 4 },
  footer: { paddingHorizontal: PAGE_PADDING },
  grow: { flex: 1, minWidth: 0 },
  card: { overflow: "hidden", borderRadius: radius["2xl"], backgroundColor: semantic.card },
  cardPhoto: { width: "100%", aspectRatio: 358 / 200 },
  cardBody: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 },
  rows: { marginTop: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: semantic.border },
  row: { flexDirection: "row", gap: 12, paddingVertical: 8 },
  photo: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.primary[100] },
  created: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: PAGE_PADDING,
  },
  check: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    borderRadius: radius.full,
    backgroundColor: semantic.primary,
  },
  createdCard: { alignSelf: "stretch", marginTop: 28 },
});
