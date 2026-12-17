import { queryOptions } from "@tanstack/react-query";
import { parseISO } from "date-fns";
import { handoverApi, recordsApi } from "../api/endpoints";
import { getApiError, getErrorMessage, getHttpStatus } from "../api/errors";
import { queryKeys } from "../api/query-keys";
import { formatInterval, INTAKE_LABEL, isWeightItem, type Intake } from "../domain/care";
import {
  HANDOVER_PHOTO_MAX,
  HANDOVER_RECORD_DAYS_MAX,
  HANDOVER_VALID_DAYS,
  type HandoverActivePreview,
  type HandoverCard,
  type HandoverPet,
  type HandoverRecord,
  type HandoverStatus,
} from "../domain/handover";
import { lifeStageName } from "../domain/species";
import {
  addDays,
  differenceInCalendarDays,
  formatDayHeading,
  formatMonthDay,
  formatMonthDayKo,
  formatTime,
  fromYmd,
  toYmd,
  ymdOf,
} from "../lib/date";
import { josa } from "../lib/josa";

/** 사진 주소가 10분짜리라 사진첩(entities/album.ts)과 같은 수명으로 둔다 */
const PHOTO_STALE_MS = 5 * 60 * 1000;
const PHOTO_GC_MS = 9 * 60 * 1000;

export const handoverQueries = {
  list: () =>
    queryOptions({
      queryKey: queryKeys.handoverCards,
      queryFn: handoverApi.list,
      staleTime: PHOTO_STALE_MS,
      gcTime: PHOTO_GC_MS,
    }),
  preview: (code: string) =>
    queryOptions({
      queryKey: queryKeys.handoverPreview(code),
      queryFn: () => handoverApi.preview(code),
      staleTime: PHOTO_STALE_MS,
      gcTime: PHOTO_GC_MS,
      // 없는 카드·너무 잦은 조회는 다시 불러도 같다
      retry: (count, error) => getHttpStatus(error) === null && count < 1,
    }),
  /** 카드에 담길 기록 수를 세려고 가장 넓은 범위(오늘을 넣어 4주)의 기록 시각을 받는다 */
  recordTimes: (petId: string, today: string) => {
    const from = recordFromYmd(HANDOVER_RECORD_DAYS_MAX, today);
    return queryOptions({
      queryKey: queryKeys.recordTimes(petId, from, today),
      queryFn: () => recordsApi.times({ petId, from, to: today }),
    });
  },
};

// ── 만들기 (T01) ─────────────────────────────────────────

/** 기록 범위의 첫날. 오늘까지 넣어 센다 (백엔드와 같다) */
export const recordFromYmd = (days: number, today: string) =>
  toYmd(addDays(fromYmd(today), 1 - days));

export const countRecordsWithin = (times: readonly string[], days: number, today: string) => {
  const from = recordFromYmd(days, today);
  return times.filter((time) => {
    const ymd = ymdOf(time);
    return ymd >= from && ymd <= today;
  }).length;
};

/** 지금 만들면 언제까지 열 수 있는지 */
export const expiryIfCreatedOn = (today: string) =>
  formatMonthDayKo(addDays(fromYmd(today), HANDOVER_VALID_DAYS));

export const HANDOVER_ALWAYS_LINE = "개체 사진 · 이름 · 종 · 모프 · 생애 단계 · 분양일";

// ── 사진 고르기 (Figma T01 사진 고르기 2차 · 대표 1 + 최대 10장) ──

/** 1/2 화면 사진 줄 설명. 고르기 전엔 안내, 고른 뒤엔 대표 사진과 고른 장 수 (대표 사진이 없으면 고른 장 수만) */
export const handoverPhotoLine = (picked: number, hasCover: boolean) =>
  picked > 0
    ? `${hasCover ? "대표 1장 + " : ""}사진 ${picked}장`
    : `직접 골라요 · 최대 ${HANDOVER_PHOTO_MAX}장`;

export const handoverPhotoPickHint = (hasCover: boolean) =>
  hasCover
    ? `대표 사진 1장은 꼭 넘어가요 · 최대 ${HANDOVER_PHOTO_MAX}장까지 더 골라요`
    : `최대 ${HANDOVER_PHOTO_MAX}장까지 골라요`;
/** 기록에 붙인 사진이 하나도 없을 때 */
export const handoverPhotoEmptyHint = (hasCover: boolean) =>
  hasCover ? "기록에 붙인 사진이 없어요. 대표 사진만 넘어가요" : "기록에 붙인 사진이 없어요";
export const HANDOVER_PHOTO_COVER_ONLY = "대표 사진만 넘기기";
export const HANDOVER_PHOTO_LIMIT = `최대 ${HANDOVER_PHOTO_MAX}장까지 고를 수 있어요`;
/** 대표 사진은 세지 않는다 */
export const handoverPhotoDone = (picked: number) => `${picked}장 선택 완료`;

type RoutineLike = { careItemName: string; intervalDays: number | null };

/** 급여 매일 · 분무 매일 외 2개 */
export function handoverRoutinesLine(routines: readonly RoutineLike[]) {
  if (routines.length === 0) return "체크 리스트가 없어요";
  const shown = routines
    .slice(0, 2)
    .map((r) =>
      r.intervalDays === null
        ? r.careItemName
        : `${r.careItemName} ${formatInterval(r.intervalDays)}`,
    )
    .join(" · ");
  const more = routines.length - 2;
  return more > 0 ? `${shown} 외 ${more}개` : shown;
}

/** 기록 범위 칩 글자. 0은 '넘기지 않음' */
export const recordDaysLabel = (days: number) =>
  days === 0 ? "넘기지 않음" : days % 7 === 0 ? `최근 ${days / 7}주` : `최근 ${days}일`;

type Scope = HandoverCard["scope"];

/** 기본 정보 · 분양일 · 체크 리스트 · 최근 2주 기록 · 사진 3장 · 내 닉네임 */
export const handoverScopeLine = (scope: Scope) =>
  [
    "기본 정보",
    "분양일",
    scope.routines && "체크 리스트",
    scope.recordDays > 0 && `${recordDaysLabel(scope.recordDays)} 기록`,
    scope.photoCount > 0 && `사진 ${scope.photoCount}장`,
    scope.nickname && "내 닉네임",
  ]
    .filter(Boolean)
    .join(" · ");

/** 카드 만들기가 막힌 이유 */
export const handoverCreateError = (error: unknown) =>
  getApiError(error)?.code === "HANDOVER_RECORD_REQUIRED"
    ? "고른 기간에 남긴 기록이 없어 카드를 만들 수 없어요."
    : getErrorMessage(error);

// ── 받은 카드 (T02) ──────────────────────────────────────

/** 크레스티드 게코 · 달마시안 (· 어린 개체) */
export const handoverPetLine = (pet: HandoverPet, withStage = false) =>
  [pet.speciesName, pet.morph, withStage && lifeStageName(pet.lifeStageCode)]
    .filter(Boolean)
    .join(" · ");

/** 남은 날: 4일 남았어요 · 10월 16일까지 볼 수 있어요. 마지막 날은 닫히는 시각을 알린다 */
export function handoverExpiry(expiresAt: string, now = new Date()) {
  const days = differenceInCalendarDays(parseISO(expiresAt), now);
  return days <= 0
    ? { strong: "오늘까지 볼 수 있어요", rest: `${formatTime(expiresAt)}에 닫혀요` }
    : {
        strong: `${days}일 남았어요`,
        rest: `${formatMonthDayKo(parseISO(expiresAt))}까지 볼 수 있어요`,
      };
}

/** 제목. 닉네임을 넘긴 카드는 보낸 사람을 먼저 적는다 */
export const handoverTitle = (card: Pick<HandoverActivePreview, "senderNickname" | "pet">) =>
  card.senderNickname
    ? `${card.senderNickname}님이 보낸\n${card.pet.name}의 돌봄 카드예요`
    : `${card.pet.name}의 돌봄 카드가\n도착했어요`;

/** 등록하면 모찌와 체크 리스트 4개가 그대로 내 파봄에 들어가요 */
export function handoverImportLine(
  card: Pick<HandoverActivePreview, "pet" | "routines">,
  how: "그대로" | "바로",
) {
  const count = card.routines?.length ?? 0;
  const what = count
    ? `${josa(card.pet.name, "과/와")} 체크 리스트 ${count}개가`
    : josa(card.pet.name, "이/가");
  return `${what} ${how} 내 파봄에 들어가요`;
}

/** 볼 수 없는 카드의 안내 (만료·취소·이미 등록·없는 링크) */
export function handoverClosedNotice(
  status: Exclude<HandoverStatus, "ACTIVE"> | "NOT_FOUND",
  expiresAt?: string,
) {
  const ask = "보낸 분께 새 링크를 요청해 주세요.";
  switch (status) {
    case "EXPIRED":
      return {
        title: expiresAt
          ? `이 카드는 ${formatMonthDayKo(parseISO(expiresAt))}에\n끝났어요`
          : "이 카드는\n끝났어요",
        body: `돌봄 카드는 만든 날부터 ${HANDOVER_VALID_DAYS}일 동안 열 수 있어요.\n${ask}`,
      };
    case "ACCEPTED":
      return {
        title: "이미 등록에 쓰인\n카드예요",
        body: `돌봄 카드는 한 번만 쓸 수 있어요.\n${ask}`,
      };
    case "REVOKED":
      return {
        title: "보낸 분이\n취소한 카드예요",
        body: `이 링크는 더 이상 열 수 없어요.\n${ask}`,
      };
    case "NOT_FOUND":
      return {
        title: "카드를\n찾을 수 없어요",
        body: "링크가 잘리지 않았는지 확인해 주세요.\n그래도 안 되면 보낸 분께 다시 요청해 주세요.",
      };
  }
}

/** 카드가 없다는 응답인지 (코드 모양이 틀려도 404) */
export const isHandoverNotFound = (error: unknown) => getHttpStatus(error) === 404;

/** 등록·취소하려던 카드의 상태가 그 사이 바뀌었는지. 다시 불러와 보여 준다 */
export const isHandoverStatusChanged = (error: unknown) =>
  ["HANDOVER_NOT_ACTIVE", "HANDOVER_ALREADY_ACCEPTED", "HANDOVER_NOT_FOUND"].includes(
    getApiError(error)?.code ?? "",
  );

// ── 최근 기록 ────────────────────────────────────────────

const ATE: readonly Intake[] = ["all", "partial", "trace_found"];

const formatValue = (record: Pick<HandoverRecord, "value" | "unit">) =>
  record.value === null ? null : `${record.value} ${record.unit ?? ""}`.trim();

/** 최근 2주 · 9월 25일 ~ 10월 8일. 카드에는 만든 날이 없어, 만료일에서 되짚는다 */
export function handoverRecordPeriod(
  card: Pick<HandoverActivePreview, "expiresAt" | "recordDays">,
) {
  const last = addDays(parseISO(card.expiresAt), -HANDOVER_VALID_DAYS);
  const first = addDays(last, 1 - card.recordDays);
  return `${formatMonthDayKo(first)} ~ ${formatMonthDayKo(last)}`;
}

export type HandoverRecordSummary = {
  careItem: string;
  title: string;
  line: string;
};

/** 항목마다 한 줄 요약. 카드에 적힌 값만으로 세고, 상태를 판단하는 말은 쓰지 않는다 */
export function summarizeHandoverRecords(
  records: readonly HandoverRecord[],
  recordDays: number,
): HandoverRecordSummary[] {
  const groups = new Map<string, HandoverRecord[]>();
  for (const record of records) {
    const group = groups.get(record.careItemName);
    if (group) group.push(record);
    else groups.set(record.careItemName, [record]);
  }
  return [...groups.values()].map((group) => summarizeGroup(group, recordDays));
}

function summarizeGroup(group: HandoverRecord[], recordDays: number): HandoverRecordSummary {
  const { careItem, careItemName } = group[0]!;
  const row = (line: string, title = careItemName) => ({ careItem, title, line });
  const done = group.filter((r) => !r.skipped);
  if (done.length === 0) return row(`${group.length}번 건너뛰었어요`);

  // 기록은 최근 것부터 온다
  const weights = isWeightItem(careItem) ? done.filter((r) => r.value !== null) : [];
  if (weights.length > 0) {
    const latest = weights[0]!;
    const first = weights[weights.length - 1]!;
    const title = `${careItemName} ${formatValue(latest)}`;
    const days = differenceInCalendarDays(fromYmd(latest.date), fromYmd(first.date));
    if (days === 0) return row(`${formatMonthDayKo(latest.date)}에 쟀어요`, title);
    const gap = Math.round((latest.value! - first.value!) * 10) / 10;
    const before = days % 7 === 0 ? `${days / 7}주` : `${days}일`;
    return row(
      gap === 0
        ? `${before} 전과 같아요`
        : `${before} 전보다 ${Math.abs(gap)} ${latest.unit ?? "g"} ${gap > 0 ? "늘었어요" : "줄었어요"}`,
      title,
    );
  }

  const observed = done.filter((r) => r.intake !== null && r.intake !== "unobserved");
  if (observed.length > 0) {
    const ate = observed.filter((r) => ATE.includes(r.intake!)).length;
    return row(`${observed.length}번 중 ${ate}번 먹었어요`);
  }

  if (careItem === "SHED_CHECK") return row(`${formatMonthDayKo(done[0]!.date)}에 확인했어요`);
  const days = new Set(done.map((r) => r.date)).size;
  return row(days >= recordDays ? "매일 했어요" : `${done.length}번 했어요`);
}

/** 급여 · 먹은 흔적 있음 / 체중 18.2 g / 분무 */
export function handoverRecordTitle(record: HandoverRecord) {
  if (record.skipped) return `${record.careItemName} · 건너뜀`;
  const value = formatValue(record);
  if (value) return `${record.careItemName} ${value}`;
  return record.intake
    ? `${record.careItemName} · ${INTAKE_LABEL[record.intake]}`
    : record.careItemName;
}

/** 날짜마다 묶는다 (10월 8일 목요일). 받은 차례를 지킨다 */
export function groupHandoverRecords(records: readonly HandoverRecord[]) {
  const groups = new Map<string, HandoverRecord[]>();
  for (const record of records) {
    const group = groups.get(record.date);
    if (group) group.push(record);
    else groups.set(record.date, [record]);
  }
  return [...groups].map(([date, items]) => ({ date, heading: formatDayHeading(date), items }));
}

// ── 보낸 카드 (T04) ──────────────────────────────────────

export const HANDOVER_STATUS_LABEL: Record<HandoverStatus, string> = {
  ACTIVE: "사용 전",
  ACCEPTED: "등록에 쓰임",
  EXPIRED: "기간 지남",
  REVOKED: "취소함",
};

/** 만든 날 10/9 · 10/16까지 */
export const handoverDatesLine = (card: Pick<HandoverCard, "createdAt" | "expiresAt">) =>
  `만든 날 ${formatMonthDay(parseISO(card.createdAt))} · ${formatMonthDay(parseISO(card.expiresAt))}까지`;

/** 10월 16일까지 열 수 있어요 */
export const handoverUntil = (expiresAt: string) => `${formatMonthDayKo(parseISO(expiresAt))}까지`;

/** 목록에서 한 장을 취소한 모습 (낙관적 반영) */
export const revokeInList = (cards: HandoverCard[] | undefined, code: string) =>
  cards?.map((card) =>
    card.code === code ? { ...card, status: "REVOKED" as const, url: null } : card,
  );

/** 저장하는 그림 파일 이름. 코드는 넣지 않는다 */
export const handoverFileName = (petName: string, kind: "qr" | "card") =>
  `${petName.replace(/[\\/:*?"<>|\s]+/g, "_")}-${kind === "qr" ? "인계카드-QR" : "돌봄카드"}.png`;
