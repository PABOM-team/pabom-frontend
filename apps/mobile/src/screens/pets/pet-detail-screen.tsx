import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { AlbumImage, albumHref, albumMosaic, albumQueries } from "@/entities/album";
import { PetName, PetPhoto, petQueries, petSpeciesLine } from "@/entities/pet";
import { CareItemIcon, recordPhotoCaption, RecordGroup, RecordRow } from "@/entities/record";
import { routinesShortLine } from "@/entities/routine";
import {
  feedResultSetOf,
  speciesQueries,
  stageName,
  useDefaultFoodNameResolver,
  useSpeciesMap,
} from "@/entities/species";
import { taskSubline, taskTitle, todayQueries } from "@/entities/task";
import { ActionSheet, DeletePetDialog, type ActionSheetItem } from "@/features/pet-lifecycle";
import { EditRecordSheet } from "@/features/record-editor";
import { useTaskActions } from "@/features/task-actions";
import { track } from "@pabom/core/analytics/analytics";
import { petsApi } from "@pabom/core/api/endpoints";
import { getErrorMessage, getHttpStatus } from "@pabom/core/api/errors";
import { invalidateCareData } from "@pabom/core/api/query-keys";
import { isWeightItem } from "@pabom/core/domain/care";
import { careEnvironment, careEnvironmentCells } from "@pabom/core/domain/care-environment";
import { lifeStageIdOf, SPECIES_LABEL } from "@pabom/core/domain/pet";
import { isKnownStage, lifeStageFromWeight } from "@pabom/core/domain/species";
import type { CareRecord } from "@pabom/core/domain/record";
import type { Task } from "@pabom/core/domain/today";
import { differenceInCalendarDays, todayYmd } from "@pabom/core/lib/date";
import { trackSaveFail } from "@/shared/lib/track-save-fail";
import { Button } from "@/shared/ui/button";
import { AreaError, InfoBox, LoadError, Skeleton, StateMessage } from "@/shared/ui/display";
import { CheckIcon, ChevronRightIcon, DotsHorizontalIcon } from "@/shared/ui/icons";
import { Screen, ScreenBody } from "@/shared/ui/screen";
import { Text } from "@/shared/ui/text";
import { colors, radius, semantic } from "@/shared/ui/theme";
import { toast } from "@/shared/ui/toast";
import { IconButton, TopBar } from "@/shared/ui/top-bar";
import { PetNotFound } from "./pet-not-found";
import { ZoomLink, ZoomPressable, ZoomTarget } from "@/shared/ui/zoom-link";
import { PhotoViewer } from "@/shared/ui/photo-viewer";

/** Figma 본문 좌우 여백 */
const GUTTER = 16;

/** SCR-P04 개체 상세: 큰 사진 · 요약 · 오늘 할 일 · 체크 리스트 · 가이드라인 · 최근 기록 */
export function PetDetailScreen() {
  const { petId } = useLocalSearchParams<{ petId: string }>();
  const species = useSpeciesMap();
  const { data, isPending, isError, error, refetch } = useQuery(petQueries.detail(petId));
  const { data: careStandards } = useQuery({
    ...speciesQueries.careStandards(data?.pet.speciesId ?? "crested_gecko"),
    enabled: Boolean(data),
  });
  const [today] = useState(() => todayYmd());
  const todayList = useQuery({ ...todayQueries.byDate(today, petId), enabled: Boolean(data) });
  const resolveFoodName = useDefaultFoodNameResolver();
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editRecordId, setEditRecordId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<CareRecord | null>(null);
  const queryClient = useQueryClient();
  const actions = useTaskActions({
    source: "pet_detail",
    onEditRecord: setEditRecordId,
    onEditRoutine: (task) =>
      router.push({
        pathname: "/pets/[petId]/routines",
        params: { petId: task.petId, edit: task.routineId },
      }),
  });
  // 단계를 모르는 개체는 최근 체중 기록으로 단계를 제안하고, 버튼 한 번으로 정한다 (Figma 댓글: 체중으로 단계 제안)
  const confirmStage = useMutation({
    mutationFn: (code: string) =>
      petsApi.update(petId, { lifeStageId: lifeStageIdOf(code), stageCertainty: "CONFIRMED" }),
    onSuccess: () => {
      track("pet_stage_set", { via: "detail_card" });
      toast("생애 단계를 정했어요");
    },
    onError: (error) => {
      trackSaveFail("pet", "stage", error);
      toast(getErrorMessage(error, "단계를 정하지 못했어요."));
    },
    onSettled: () => invalidateCareData(queryClient),
  });

  if (isPending) {
    return (
      <Screen style={styles.screen}>
        <TopBar fallbackHref="/pets" />
        <ScreenBody gap={12} contentStyle={styles.content}>
          <Skeleton height={220} />
          <Skeleton height={77} />
          <Skeleton height={134} />
        </ScreenBody>
      </Screen>
    );
  }

  // 없는 개체(남의 개체 포함)는 E01, 그 밖의 실패는 C1-2
  if (isError && getHttpStatus(error) === 404) return <PetNotFound />;
  if (isError) {
    return (
      <Screen style={styles.screen}>
        <TopBar fallbackHref="/pets" />
        <LoadError
          screen="pet_detail"
          error={error}
          style={{ flex: 1, justifyContent: "center" }}
          onRetry={() => refetch()}
        />
      </Screen>
    );
  }

  const { pet, routines, recentRecords } = data;
  const spec = species.get(pet.speciesId);
  const stageUnknown = !isKnownStage(pet.lifeStageCode);
  const stage = stageName(spec, pet.lifeStageCode);
  // 단계를 모르면 체크 리스트처럼 어린 개체 기준 (백엔드 UNKNOWN → JUVENILE fallback)
  const basisStage = stageUnknown ? stageName(spec, "juvenile") : stage;
  const environment = careEnvironmentCells(careEnvironment(pet.speciesId));
  const lastWeight = recentRecords?.find((r) => isWeightItem(r.careItem) && r.weightG)?.weightG;
  const suggested = stageUnknown && spec ? lifeStageFromWeight(spec, lastWeight) : null;
  const since = pet.acquiredOn ?? pet.createdAt.slice(0, 10);
  const togetherDays = differenceInCalendarDays(new Date(), parseISO(since)) + 1;
  const todos = (todayList.data?.items ?? []).filter(
    (t) => t.petId === pet.id && t.state === "todo",
  );

  const menuItems: ActionSheetItem[] = [
    {
      label: "정보 수정",
      description: "이름 · 성별 · 부화일 · 사진",
      onSelect: () => router.push({ pathname: "/pets/[petId]/edit", params: { petId: pet.id } }),
    },
    {
      label: "인계 카드 만들기",
      description: "받는 분이 그대로 등록할 수 있는 링크",
      onSelect: () =>
        router.push({ pathname: "/pets/[petId]/handover", params: { petId: pet.id } }),
    },
    {
      label: "개체 삭제",
      description: "모든 기록이 사라지고 되돌릴 수 없어요",
      tone: "danger",
      onSelect: () => setDeleteOpen(true),
    },
  ];

  return (
    <Screen style={styles.screen}>
      <TopBar
        title={pet.name}
        fallbackHref="/pets"
        trailing={
          <IconButton accessibilityLabel={`${pet.name} 메뉴`} onPress={() => setMenuOpen(true)}>
            <DotsHorizontalIcon />
          </IconButton>
        }
      />
      <ScreenBody gap={12} contentStyle={styles.content}>
        <View style={styles.head}>
          {/* 목록의 사진 카드와 맞춰지는 자리. 밀어서 돌아갈 때 이 사진이 카드 사진으로 작아진다 */}
          <ZoomTarget>
            <PetPhoto src={pet.photoUrl} style={styles.hero} />
          </ZoomTarget>
          <View style={{ height: 8 }} />
          <PetName pet={pet} variant="title-md" />
          <Text variant="body-lg" color={semantic.mutedForeground}>
            {[petSpeciesLine(pet), `함께한 지 ${togetherDays}일`].join(" · ")}
          </Text>
        </View>

        <View style={styles.summary}>
          <SummaryCell
            label="생애 단계"
            value={stageUnknown ? "확인 전" : stage}
            muted={stageUnknown}
          />
          <SummaryCell
            label="부화일"
            value={pet.hatchedOn ? format(parseISO(pet.hatchedOn), "M월 d일") : "모름"}
            muted={!pet.hatchedOn}
          />
          <SummaryCell
            label="체중"
            value={lastWeight ? `${lastWeight.toFixed(1)} g` : "아직 없음"}
            muted={!lastWeight}
          />
        </View>
        {stageUnknown && !suggested ? (
          <Text variant="body-md" color={semantic.mutedForeground}>
            체중을 처음 기록하면 생애 단계를 제안해 드려요
          </Text>
        ) : null}
        {suggested ? (
          <InfoBox tone="primary" style={styles.suggestBox}>
            <Text variant="body-md" color={semantic.secondaryText} style={{ flex: 1 }}>
              체중 {lastWeight}g으로 보면{" "}
              <Text variant="body-md" weight="bold">
                {suggested.name}
              </Text>
              예요.
            </Text>
            <Button
              size="sm"
              disabled={confirmStage.isPending}
              onPress={() => confirmStage.mutate(suggested.code)}
            >
              {`${suggested.name}로 정하기`}
            </Button>
          </InfoBox>
        ) : null}

        {environment.length ? (
          <>
            <SectionTitle>{`적정 환경 · ${basisStage} 기준`}</SectionTitle>
            <View style={styles.summary}>
              {environment.map((cell) => (
                <SummaryCell key={cell.key} label={cell.label} value={cell.value} />
              ))}
            </View>
          </>
        ) : null}

        <AlbumPreview petId={pet.id} />

        {todos.length ? (
          <>
            <SectionTitle>{`오늘 할 일 ${todos.length}`}</SectionTitle>
            <RecordGroup>
              {todos.map((task, index) => (
                <TaskRow
                  key={task.routineId}
                  task={task}
                  first={index === 0}
                  title={taskTitle(task, resolveFoodName(pet.speciesId, task.careItem))}
                  subline={taskSubline(task, feedResultSetOf(careStandards, task.careItem))}
                  checking={actions.checkingId === task.routineId}
                  onCheck={() => actions.check(task)}
                  onOpen={() => actions.openBasis(task)}
                />
              ))}
            </RecordGroup>
          </>
        ) : null}

        <RecordGroup>
          <LinkRow
            title="체크 리스트"
            subline={routinesShortLine(routines) || "아직 없어요"}
            href={{ pathname: "/pets/[petId]/routines", params: { petId: pet.id } }}
          />
          <LinkRow
            first={false}
            title={`${SPECIES_LABEL[pet.speciesId]} 가이드라인`}
            subline={`${basisStage} 기준 · 급여 · 분무 주기와 근거`}
            href={{
              pathname: "/settings/guidelines/[speciesId]",
              params: { speciesId: pet.speciesId, petId: pet.id },
            }}
          />
        </RecordGroup>

        <SectionTitle>최근 기록</SectionTitle>
        {recentRecords === null ? (
          <RecordGroup>
            <StateMessage
              compact
              title="최근 기록을 불러오지 못했어요"
              action={{ label: "다시 시도", onPress: () => refetch(), variant: "outline" }}
              style={{ paddingVertical: 16 }}
            />
          </RecordGroup>
        ) : recentRecords.length === 0 ? (
          <RecordGroup style={styles.emptyRecords}>
            <Text variant="body-lg" color={semantic.mutedForeground} align="center">
              아직 기록이 없어요
            </Text>
          </RecordGroup>
        ) : (
          <RecordGroup>
            {recentRecords.map((record, index) => (
              <RecordRow
                key={record.id}
                record={record}
                variant="list"
                first={index === 0}
                date={format(parseISO(record.occurredAt), "M월 d일")}
                feedResultSet={feedResultSetOf(careStandards, record.careItem)}
                onPress={() => setEditRecordId(record.id)}
                onPhotoPress={() => setViewing(record)}
              />
            ))}
          </RecordGroup>
        )}
        {recentRecords?.length ? (
          <ZoomLink href={{ pathname: "/pets/[petId]/records", params: { petId: pet.id } }}>
            <Pressable accessibilityRole="link" hitSlop={8} style={styles.allRecords}>
              <Text variant="body-lg" weight="medium" color={semantic.primary}>
                전체 기록 보기 ›
              </Text>
            </Pressable>
          </ZoomLink>
        ) : null}
      </ScreenBody>

      {actions.sheets}
      <ActionSheet
        label={`${pet.name} 메뉴`}
        open={menuOpen}
        onOpenChange={setMenuOpen}
        items={menuItems}
      />
      <DeletePetDialog pet={pet} open={deleteOpen} onOpenChange={setDeleteOpen} />
      <EditRecordSheet
        recordId={editRecordId}
        speciesId={pet.speciesId}
        onOpenChange={(open) => !open && setEditRecordId(null)}
      />
      <PhotoViewer
        open={Boolean(viewing)}
        onOpenChange={(open) => !open && setViewing(null)}
        photos={viewing?.photos ?? []}
        title={viewing ? recordPhotoCaption(viewing) : undefined}
        memo={viewing?.memo}
      />
    </Screen>
  );
}

/**
 * 사진첩 미리보기 (Figma ①): 큰 칸 1 + 작은 칸 4. 마지막 칸은 '+N' 으로 사진첩(②)에,
 * 나머지는 그 사진의 기록부터 보는 ③ 으로. 사진이 없으면 영역째 숨긴다
 */
function AlbumPreview({ petId }: { petId: string }) {
  const summary = useQuery(albumQueries.summary(petId));
  const { width } = useWindowDimensions();
  const content = width - GUTTER * 2;

  if (summary.isPending) {
    return (
      <View style={styles.album}>
        <Skeleton shape="bar" width={80} height={20} style={styles.sectionTitle} />
        <Skeleton height={content / 2} />
      </View>
    );
  }
  if (summary.isError) {
    return <AreaError message="사진첩을 불러오지 못했어요" onRetry={() => summary.refetch()} />;
  }
  if (summary.data.photoCount === 0) return null;

  const { main, rest, more } = albumMosaic(summary.data);
  const big = rest.length ? (content - 6) / 2 : content;
  const small = (big - 4) / 2;
  const open = (itemId: string | null) =>
    router.push(itemId ? albumHref(petId, { item: itemId }) : albumHref(petId));

  return (
    <View style={styles.album} accessibilityLabel="사진첩">
      <View style={styles.albumHead}>
        <View style={{ flex: 1 }}>
          <SectionTitle>{`사진첩 ${summary.data.photoCount}`}</SectionTitle>
        </View>
        <Pressable
          accessibilityRole="link"
          hitSlop={12}
          onPress={() => router.push(albumHref(petId))}
          style={({ pressed }) => [styles.sectionTitle, pressed && { opacity: 0.8 }]}
        >
          <Text variant="body-lg" weight="medium" color={semantic.subtleForeground}>
            전체 보기 ›
          </Text>
        </Pressable>
      </View>
      {main ? (
        <View style={styles.mosaic}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="최근 사진 보기"
            onPress={() => open(main.itemId)}
            style={({ pressed }) => [
              styles.albumTile,
              { width: big, height: rest.length ? big : big / 2, borderRadius: radius.xl },
              pressed && styles.tilePressed,
            ]}
          >
            <AlbumImage petId={petId} src={main.url} />
          </Pressable>
          {rest.length ? (
            <View style={[styles.mosaicRest, { width: big }]}>
              {rest.map((photo, index) => {
                const last = index === rest.length - 1 && more > 0;
                return (
                  <Pressable
                    key={photo.id}
                    accessibilityRole="link"
                    accessibilityLabel={last ? `사진 ${more}장 더 보기` : "사진 보기"}
                    onPress={() => (last ? open(null) : open(photo.itemId))}
                    style={({ pressed }) => [
                      styles.albumTile,
                      { width: small, height: small },
                      pressed && styles.tilePressed,
                    ]}
                  >
                    <AlbumImage petId={petId} src={photo.url} />
                    {last ? (
                      <View style={styles.more}>
                        <Text variant="body-xl" weight="bold" color={colors.white}>
                          {`+${more}`}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text
      variant="body-xl"
      weight="semibold"
      color={semantic.secondaryText}
      accessibilityRole="header"
      style={styles.sectionTitle}
    >
      {children}
    </Text>
  );
}

/** 요약 칸 (생애 단계 · 부화일 · 체중, 적정 환경 핫존 · 쿨존 · 습도). 모르는 값은 회색 */
function SummaryCell({
  label,
  value,
  muted = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <View style={styles.cell}>
      <Text
        variant="body-xl"
        weight="bold"
        align="center"
        numberOfLines={1}
        color={muted ? semantic.subtleForeground : semantic.foreground}
      >
        {value}
      </Text>
      <Text variant="body-md" weight="medium" align="center" color={semantic.subtleForeground}>
        {label}
      </Text>
    </View>
  );
}

/** 흰 묶음 안 이동 줄 (체크 리스트 · 가이드라인) */
function LinkRow({
  title,
  subline,
  href,
  first = true,
}: {
  title: string;
  subline: string;
  href: Href;
  first?: boolean;
}) {
  // 이 줄에서 다음 화면이 커져 나온다 (iOS 줌 전환)
  return (
    <ZoomPressable
      href={href}
      accessibilityRole="link"
      style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
    >
      {first ? null : <View style={styles.linkDivider} />}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text variant="body-xl" weight="semibold">
          {title}
        </Text>
        <Text variant="body-md" color={semantic.subtleForeground} numberOfLines={1}>
          {subline}
        </Text>
      </View>
      <ChevronRightIcon size={20} color={semantic.subtleForeground} />
    </ZoomPressable>
  );
}

/** 오늘 할 일 줄 (Figma 할 일 카드): 항목 아이콘 · 제목 + 배지 · 주기 · 오른쪽 체크 */
function TaskRow({
  task,
  title,
  subline,
  first,
  checking,
  onCheck,
  onOpen,
}: {
  task: Task;
  title: string;
  subline: string;
  first: boolean;
  checking: boolean;
  onCheck: () => void;
  onOpen: () => void;
}) {
  const badge = task.overdueDays > 0 ? `${task.overdueDays}일 지남` : "오늘";
  return (
    <View style={styles.taskRow}>
      {first ? null : <View style={styles.taskDivider} />}
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.taskMain}>
        <CareItemIcon code={task.careItem} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={styles.taskTitle}>
            <Text variant="body-xl" weight="semibold" numberOfLines={1} style={{ flexShrink: 1 }}>
              {title}
            </Text>
            <Pill danger={task.overdueDays > 0}>{badge}</Pill>
          </View>
          {subline ? (
            <Text
              variant="body-md"
              weight="medium"
              color={semantic.mutedForeground}
              numberOfLines={1}
            >
              {subline}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} 완료 체크`}
        disabled={checking}
        hitSlop={10}
        onPress={onCheck}
        style={({ pressed }) => [
          styles.check,
          (pressed || checking) && { backgroundColor: semantic.primary },
        ]}
      >
        <CheckIcon size={16} color={semantic.card} strokeWidth={3} />
      </Pressable>
    </View>
  );
}

function Pill({ children, danger }: { children: ReactNode; danger: boolean }) {
  return (
    <View style={styles.pill}>
      <Text
        variant="body-md"
        weight="medium"
        color={danger ? semantic.destructive : semantic.secondaryText}
      >
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: semantic.screen },
  content: { paddingHorizontal: GUTTER, paddingBottom: 40 },
  head: { gap: 4 },
  hero: { width: "100%", height: 220 },
  summary: {
    flexDirection: "row",
    paddingVertical: 16,
    borderRadius: radius.xl,
    backgroundColor: semantic.card,
  },
  cell: { flex: 1, minWidth: 0, alignItems: "center", gap: 2 },
  suggestBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sectionTitle: { marginTop: 4 },
  linkRow: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  linkDivider: {
    position: "absolute",
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: semantic.border,
  },
  pressed: { backgroundColor: semantic.muted },
  taskRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  taskDivider: {
    position: "absolute",
    top: 0,
    left: 64,
    right: 16,
    height: 1,
    backgroundColor: semantic.border,
  },
  taskMain: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  taskTitle: { flexDirection: "row", alignItems: "center", gap: 6 },
  pill: {
    height: 20,
    justifyContent: "center",
    paddingHorizontal: 6,
    borderRadius: radius.full,
    backgroundColor: semantic.muted,
  },
  check: {
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: semantic.input,
  },
  album: { gap: 10 },
  albumHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  mosaic: { flexDirection: "row", gap: 6 },
  mosaicRest: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  albumTile: { overflow: "hidden", borderRadius: radius.lg, backgroundColor: colors.primary[100] },
  tilePressed: { opacity: 0.8 },
  more: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  emptyRecords: { paddingVertical: 24 },
  allRecords: { alignSelf: "center", paddingVertical: 4 },
});
