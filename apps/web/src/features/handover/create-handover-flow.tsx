"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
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
import { trackSaveFail } from "@/shared/lib/track-save-fail";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { ChipGroup } from "@/shared/ui/chip";
import { InfoBox, StepProgress } from "@/shared/ui/display";
import { Switch } from "@/shared/ui/form";
import { Group, GroupRow, RoundThumb, RowText, SectionLabel } from "@/shared/ui/group";
import { CheckIcon, XIcon } from "@/shared/ui/icons";
import { Screen, ScreenBody, ScreenFooter } from "@/shared/ui/screen";
import { toast } from "@/shared/ui/toast";
import { IconButton, TopBar } from "@/shared/ui/top-bar";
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

/** Figma: X 를 누르면 개체 상세로 디졸브 0.2초 (ease-out) */
const LEAVE_MS = 200;

/** SCR-T01 인계 카드 만들기: 고르기(· 사진 고르기) → 받는 분에게 보이는 모습 → 공유 */
export function CreateHandoverFlow({ pet, routines }: { pet: Pet; routines: Routine[] }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [today] = useState(todayYmd);
  const [step, setStep] = useState<Step>("scope");
  const [leaving, setLeaving] = useState(false);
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
  // 들어온 화면으로 뒤로 간다 (앱과 같다). 개체 상세는 동적 라우트라 replace 하면 서버 응답을 기다리는 동안
  // 사라진 화면이 빈 채로 남는데, 뒤로 가기는 라우터 캐시에서 바로 돌아온다. 바로 들어왔으면 개체 상세로
  const leave = () => {
    if (window.history.length > 1) router.back();
    else router.replace(`/pets/${pet.id}`);
  };
  const dissolve = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(leave, LEAVE_MS);
  };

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

  const fade = cn(
    "transition-opacity duration-200 ease-out",
    leaving && "pointer-events-none opacity-0",
  );
  if (created) {
    return (
      <CreatedView pet={pet} draft={draft} card={created} className={fade} onClose={dissolve} />
    );
  }

  return (
    <Screen className={fade}>
      <TopBar
        title={step === "photos" ? "사진 고르기" : "인계 카드 만들기"}
        onLeading={step === "scope" ? leave : () => goTo("scope")}
        trailing={
          <IconButton aria-label="닫기" onClick={dissolve}>
            <XIcon />
          </IconButton>
        }
      />
      <StepProgress
        step={step === "preview" ? 2 : 1}
        total={2}
        label={step === "preview" ? "미리보기" : "넘길 정보"}
        className="shrink-0 px-4 pt-1 pb-2"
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
    <div>
      <h2 className="text-title-sm whitespace-pre-line text-foreground">{title}</h2>
      <p className="mt-2 text-body-lg text-muted-foreground">{description}</p>
    </div>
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
      <ScreenBody flush gap={12} className="px-4 pt-3">
        <StepTitle
          title={`${pet.name}의 어떤 정보를\n넘길까요?`}
          description={`받는 분은 링크로 ${HANDOVER_VALID_DAYS}일 동안 볼 수 있어요`}
        />
        <Group className="mt-2">
          <GroupRow>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-body-md font-medium text-subtle-foreground">항상 넘어가요</span>
              <span className="text-body-lg font-semibold text-gray-700">
                {HANDOVER_ALWAYS_LINE}
              </span>
            </span>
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
                <button type="button" className="text-left" onClick={onPickPhotos}>
                  {handoverPhotoLine(draft.photos.length, Boolean(pet.photoUrl))}
                </button>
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
      <ScreenFooter className="px-4">
        <Button
          size="xl"
          disabled={sharesRecords && (count === 0 || times.isPending)}
          onClick={onNext}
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
      <Switch aria-label={title} checked={checked} disabled={disabled} onCheckedChange={onChange} />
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
      <ScreenBody flush gap={16} className="px-4 pt-3">
        <StepTitle
          title={"받는 분에게\n이렇게 보여요"}
          description="링크를 받은 사람만 볼 수 있어요"
        />
        <div className="overflow-hidden rounded-2xl bg-card">
          <PetPhoto src={pet.photoUrl} className="aspect-[358/200] w-full rounded-none" />
          <div className="px-4 pt-4 pb-3">
            <p className="text-title-xs text-foreground">{pet.name}</p>
            <p className="mt-1 text-body-lg text-muted-foreground">
              {petSpeciesLine(pet)} · {lifeStageName(pet.lifeStageCode)}
            </p>
            <dl className="mt-3 border-t border-border pt-2">
              {rows.map((row) => (
                <div key={row.label} className="flex gap-3 py-2 text-body-lg">
                  <dt className="shrink-0 text-muted-foreground">{row.label}</dt>
                  <dd
                    className={cn(
                      "min-w-0 flex-1 text-right font-semibold",
                      row.muted ? "text-subtle-foreground" : "text-foreground",
                    )}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
            {draft.photos.length > 0 ? (
              <div className="mt-1 scrollbar-none flex gap-1.5 overflow-x-auto pb-1">
                {draft.photos.map((photo) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={photo.id}
                    src={photo.url}
                    alt=""
                    className="size-14 shrink-0 rounded-lg bg-primary-100 object-cover"
                  />
                ))}
              </div>
            ) : null}
          </div>
        </div>
        {replaces ? (
          <InfoBox>새로 만들면 먼저 보낸 {pet.name}의 카드는 더 이상 열리지 않아요.</InfoBox>
        ) : null}
      </ScreenBody>
      <ScreenFooter className="px-4">
        <p className="text-center text-body-md text-muted-foreground">
          만들면 {expiryIfCreatedOn(today)}까지 열 수 있어요 · 언제든 링크를 끌 수 있어요
        </p>
        <Button size="xl" loading={pending} onClick={onCreate}>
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
  className,
  onClose,
}: {
  pet: Pet;
  draft: Draft;
  card: HandoverCreated;
  className?: string;
  onClose: () => void;
}) {
  const [qrOpen, setQrOpen] = useState(false);
  return (
    <Screen className={className}>
      <TopBar
        leading="none"
        trailing={
          <IconButton aria-label="닫기" onClick={onClose}>
            <XIcon />
          </IconButton>
        }
      />
      <ScreenBody flush className="flex flex-col items-center justify-center px-4 text-center">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <CheckIcon className="size-8" />
        </span>
        <h1 className="mt-5 text-title-sm whitespace-pre-line text-foreground">
          {`${pet.name}의 인계 카드를\n만들었어요`}
        </h1>
        <p className="mt-2 text-body-lg text-muted-foreground">
          {handoverUntil(card.expiresAt)} 열 수 있어요
        </p>
        <Group className="mt-7 w-full shrink-0">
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
        <Link
          href="/settings/handover-cards"
          className="mt-3 flex min-h-11 items-center px-3 text-body-lg font-medium text-primary"
        >
          보낸 카드 보기
        </Link>
      </ScreenBody>
      <ScreenFooter className="px-4">
        <Button size="xl" onClick={() => shareLink(card.url, pet.name)}>
          공유하기
        </Button>
        <Button
          variant="ghost"
          size="xl"
          onClick={() => {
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
