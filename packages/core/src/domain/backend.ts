import { z } from "zod";
import { SKIP_REASONS, type Intake } from "./care";

/**
 * 백엔드 응답·요청 모양 (스웨거 dev.api.pabom.app/v3/api-docs, components.schemas).
 * 화면은 이 모양을 직접 쓰지 않고 src/shared/api/adapters.ts가 화면용 도메인 모델로 바꾼다.
 * 백엔드는 숫자 ID와 대문자 코드를 쓰고, 프론트 도메인은 문자열 ID와 소문자 값을 쓴다 (관리 항목 코드는 그대로).
 * 종·개체 응답은 src/shared/domain/species.ts·pet.ts에 있다.
 */

const id = z.number().int();
/** 백엔드 시각은 +09:00 오프셋이 붙거나(…Z) 오프셋 없이(meta.timestamp) 온다 */
const dateTime = z.iso.datetime({ offset: true, local: true });
const date = z.iso.date();
const json = z.record(z.string(), z.unknown());

// ── 공통 봉투 ─────────────────────────────────────────────

/** ApiResponseBody.meta */
export const backendMetaSchema = z.object({ timestamp: dateTime, path: z.string() });

// ── 코드 대응표 ───────────────────────────────────────────

/**
 * 관리 항목 코드(itemCode·careItemCode)는 대응표 없이 그대로 쓴다. 종마다 항목이 다르고(dev 백엔드:
 * CLEAN·FEED·FEED_INSECT·MIST·SHED_CHECK·UVB_LAMP·WATER·WEIGHT·HUMID_HIDE·MULTIVITAMIN) 앞으로 늘 수 있다.
 * 이름은 careItemName·itemName, 기록 방식은 recordType(OX·FEED·WEIGHT)으로 받는다
 */
export const backendOutcomeSchema = z.enum([
  "ATE_ALL",
  "ATE_PART",
  "REFUSED",
  "NOT_OBSERVED",
  /** 크레스티드 게코 인공 사료(DIET) 급여 전용 */
  "EATING_TRACE_FOUND",
  "EATING_TRACE_NOT_FOUND",
]);
export type BackendOutcome = z.infer<typeof backendOutcomeSchema>;
export const OUTCOME_CODE: Record<Intake, BackendOutcome> = {
  all: "ATE_ALL",
  partial: "ATE_PART",
  none: "REFUSED",
  unobserved: "NOT_OBSERVED",
  trace_found: "EATING_TRACE_FOUND",
  trace_not_found: "EATING_TRACE_NOT_FOUND",
};

export const skipReasonCodeSchema = z.enum(["PET_CONDITION", "SCHEDULE", "OTHER"]);
export type SkipReasonCode = z.infer<typeof skipReasonCodeSchema>;
/** 건너뛰기 이유 칩(SKIP_REASONS) ↔ reasonCode. 순서가 같다 */
export const SKIP_REASON_CODE: Record<(typeof SKIP_REASONS)[number], SkipReasonCode> = {
  [SKIP_REASONS[0]]: "PET_CONDITION",
  [SKIP_REASONS[1]]: "SCHEDULE",
  [SKIP_REASONS[2]]: "OTHER",
};

export const backendRecordTypeSchema = z.enum(["DONE", "SKIPPED"]);
export const timePrecisionSchema = z.enum(["EXACT", "DATE_ONLY"]);
export const todayStatusSchema = z.enum(["OVERDUE", "DUE", "NEEDS_RESULT", "DONE", "SKIPPED"]);
export type TodayStatus = z.infer<typeof todayStatusSchema>;
/**
 * 주기가 정해진 곳: GUIDELINE · USER_CUSTOM · HANDOVER(인계 카드로 받은 체크 리스트).
 * 화면은 USER_CUSTOM 인지만 본다. 값이 늘어도 개체 상세·체크 리스트가 통째로 막히지 않게 문자열로 받는다
 */
export const cycleSourceSchema = z.string();
/** 관리 루틴 수정 이유 (UpdateRoutineRequest.reason). 앱 화면에는 아직 이유 입력이 없다 */
export const routineReasonSchema = z.enum([
  "BOTHERSOME",
  "MISMATCH",
  "SPECIAL_CONDITION",
  "PREFERENCE",
]);

/** care-standards의 lifeStage → 앱 단계 code. 해츨링 기준이 오면 어린 개체로 합친다 (Figma 댓글) */
export const LIFE_STAGE_CODE_OF: Record<string, string> = {
  HATCHLING: "juvenile",
  JUVENILE: "juvenile",
  ADULT: "adult",
};

/** POST /files?purpose= (PET_PHOTO·RECORD_PHOTO만 업로드 가능) */
export const FILE_PURPOSE = { pet: "PET_PHOTO", record: "RECORD_PHOTO" } as const;
export type FilePurpose = keyof typeof FILE_PURPOSE;

/** {a: "A"} → {A: "a"} */
export function invert<K extends string, V extends string>(table: Record<K, V>) {
  return Object.fromEntries(Object.entries(table).map(([k, v]) => [v, k])) as Record<V, K>;
}

// ── 관리 루틴 ─────────────────────────────────────────────

/** GET /pets/{petId}/routines 한 줄 (PetRoutineResult) */
export const backendPetRoutineSchema = z.object({
  routineId: id,
  petId: id,
  careItemCode: z.string(),
  careItemName: z.string(),
  active: z.boolean(),
  intervalDays: z.number().int(),
  cycleSource: cycleSourceSchema,
  // 주기를 직접 바꾼 루틴(USER_CUSTOM)은 기준값들이 null 로 온다 (dev 서버 확인)
  defaultCycleDays: z.number().int().nullish(),
  minDays: z.number().int().nullish(),
  maxDays: z.number().int().nullish(),
  isOutOfRange: z.boolean().nullish(),
  /** 꺼진 루틴(active=false)은 둘 다 null로 온다 */
  nextDueAt: dateTime.nullable(),
  startDate: date.nullable(),
  guidelineVersion: z.string(),
  /** OX·FEED·WEIGHT. 모르는 값이 와도 어댑터가 O/X로 다룬다 */
  recordType: z.string(),
  /** 적용 조건 설명 (H04 '적용 조건'에 그대로 보여 준다) */
  description: z.string().nullish(),
  // ── 백엔드에 아직 없는 값. [백엔드 요청 backend#64] 급여 먹이 이름 ──
  foodName: z.string().nullish(),
});
export type BackendPetRoutine = z.infer<typeof backendPetRoutineSchema>;

/** PATCH /routines/{id}·POST /routines/{id}/reset 응답의 routine (RoutineDetailsResult) */
export const backendRoutineDetailsSchema = z.object({
  id,
  petId: id,
  itemCode: z.string(),
  itemName: z.string(),
  intervalDays: z.number().int(),
  isEnabled: z.boolean(),
  cycleSource: cycleSourceSchema,
  /** 꺼진 루틴이면 null일 수 있다 (PetRoutineResult와 같은 규칙으로 본다) [백엔드 확인 필요] */
  startDate: date.nullable(),
  nextDueAt: dateTime.nullable(),
  versionLabel: z.string(),
  /** 기록 방식. 스웨거 RoutineDetailsResult에는 없어 코드로 짐작한다 [백엔드 확인 필요] */
  recordType: z.string().nullish(),
  // 주기를 직접 바꾼 루틴(USER_CUSTOM)은 기준값들이 null 로 온다 (dev 서버 확인)
  defaultCycleDays: z.number().int().nullish(),
  minDays: z.number().int().nullish(),
  maxDays: z.number().int().nullish(),
  isOutOfRange: z.boolean().nullish(),
  reason: routineReasonSchema.nullish(),
  reasonNote: z.string().nullish(),
  modifiedAt: dateTime.nullish(),
  foodName: z.string().nullish(),
});
export type BackendRoutineDetails = z.infer<typeof backendRoutineDetailsSchema>;

/** RoutineMutationResult */
export const backendRoutineMutationSchema = z.object({
  routine: backendRoutineDetailsSchema,
  previous: z
    .object({
      intervalDays: z.number().int(),
      isEnabled: z.boolean(),
      startDate: date.nullable(),
      cycleSource: cycleSourceSchema,
      versionLabel: z.string(),
    })
    .nullish(),
});

/** 완료·건너뛰기·미루기 뒤의 루틴 상태 (RoutineState) */
export const backendRoutineStateSchema = z.object({
  id,
  /**
   * 미루기 응답에는 이 칸이 아예 없다 (스웨거와 다름, dev 서버 확인).
   * 대신 baseDueOn·postponedTo·postponedAt이 온다. 없으면 null로 본다 [백엔드 확인 필요]
   */
  lastDoneOn: date.nullish(),
  nextDueOn: date.nullable(),
});
export type BackendRoutineState = z.infer<typeof backendRoutineStateSchema>;

/** 완료·건너뛰기 응답의 record (Record. 상세 RecordResponse보다 칸이 적다) */
export const backendRecordLiteSchema = z.object({
  id,
  recordType: backendRecordTypeSchema,
  itemCode: z.string(),
  occurredAt: dateTime,
  timePrecision: timePrecisionSchema,
  outcome: backendOutcomeSchema.nullable(),
  valueNum: z.number().nullable(),
  unit: z.string().nullable(),
  reasonCode: skipReasonCodeSchema.nullable(),
  memo: z.string().nullable(),
});
export type BackendRecordLite = z.infer<typeof backendRecordLiteSchema>;

/** RoutineActionResult (POST complete·skip) */
export const backendRoutineActionSchema = z.object({
  record: backendRecordLiteSchema,
  routine: backendRoutineStateSchema,
  todayStatus: todayStatusSchema.nullable(),
});

/** RoutinePostponeResult */
export const backendRoutinePostponeSchema = z.object({ routine: backendRoutineStateSchema });

/** PATCH /routines/{id} (UpdateRoutineRequest). 보낸 칸만 바뀐다 */
export type BackendRoutineUpdate = {
  intervalDays?: number;
  isEnabled?: boolean;
  startDate?: string;
  reason?: z.infer<typeof routineReasonSchema>;
  reasonNote?: string;
  /** [백엔드 요청 backend#64] 급여 먹이 이름. 아직 스웨거에 없다 */
  foodName?: string | null;
};

/** POST /routines/{id}/complete (CompleteRoutineRequest) */
export type BackendCompleteRequest = {
  clientRequestId: string;
  occurredAt?: string | null;
  timePrecision?: "EXACT" | "DATE_ONLY" | null;
  outcome?: BackendOutcome | null;
  valueNum?: number | null;
  detail?: Record<string, unknown> | null;
  memo?: string | null;
};

/** POST /routines/{id}/skip (SkipRoutineRequest) */
export type BackendSkipRequest = {
  clientRequestId: string;
  occurredOn?: string | null;
  reasonCode?: SkipReasonCode | null;
  memo?: string | null;
};

/** POST /routines/{id}/postpone (PostponeRoutineRequest). null이면 미루기 취소 */
export type BackendPostponeRequest = { postponeTo: string | null };

// ── 오늘 할 일 ────────────────────────────────────────────

/** Task */
export const backendTaskSchema = z.object({
  routineId: id,
  itemCode: z.string(),
  itemName: z.string(),
  status: todayStatusSchema,
  dueDate: date,
  /** 지나지 않은 할 일은 null로 온다 */
  overdueDays: z.number().int().nullish(),
  /** OX·FEED·WEIGHT (루틴의 recordType과 같다) */
  resultType: z.string().nullish(),
  unit: z.string().nullish(),
  lastRecord: z
    .object({
      recordId: id,
      recordType: backendRecordTypeSchema,
      occurredAt: dateTime,
      outcome: backendOutcomeSchema.nullish(),
      value: z.number().nullish(),
      unit: z.string().nullish(),
    })
    .nullish(),
  /** 급여 할 일의 먹이 이름. 완료한 급여는 기록에 적은 먹이 이름이 온다 (backend#73) */
  foodName: z.string().nullish(),
  // ── 백엔드에 아직 없는 값. [백엔드 요청] 화면(D1 카드 두 번째 줄)에 필요하다 ──
  /** N일마다 */
  intervalDays: z.number().int().nullish(),
  /** 미룬 할 일이면 원래 예정일 */
  originalDueDate: date.nullish(),
});
export type BackendTask = z.infer<typeof backendTaskSchema>;

/** PetTasks */
export const backendPetTasksSchema = z.object({
  petId: id,
  name: z.string(),
  speciesCommonName: z.string().nullish(),
  photo: z.object({ fileId: id.nullish() }).nullish(),
  stageNotice: z.string().nullish(),
  tasks: z.array(backendTaskSchema).default([]),
});
export type BackendPetTasks = z.infer<typeof backendPetTasksSchema>;

/** GET /today (TodayResult) */
export const backendTodaySchema = z.object({
  date,
  summary: z
    .object({
      dueCount: z.number().int(),
      overdueCount: z.number().int(),
      needsResultCount: z.number().int(),
      doneCount: z.number().int(),
      skippedCount: z.number().int(),
      reportCount: z.number().int(),
    })
    .nullish(),
  emptyReason: z.enum(["NO_PETS", "NOTHING_DUE", "ALL_DONE"]).nullish(),
  nextUpcoming: z
    .object({ routineId: id, petId: id, itemCode: z.string(), dueDate: date })
    .nullish(),
  pets: z.array(backendPetTasksSchema).default([]),
});
export type BackendToday = z.infer<typeof backendTodaySchema>;

// ── 기록 ──────────────────────────────────────────────────

/** RecordResponse (상세·생성·정정·복구 응답) */
export const backendRecordSchema = z.object({
  id,
  petId: id,
  petName: z.string(),
  routineId: id.nullable(),
  itemCode: z.string(),
  itemName: z.string(),
  recordType: backendRecordTypeSchema,
  /** 스웨거 enum은 MANUAL뿐이다. [백엔드 확인 필요] 할 일 체크로 만든 기록의 source 값 */
  source: z.string(),
  occurredAt: dateTime,
  timePrecision: timePrecisionSchema,
  createdAt: dateTime,
  updatedAt: dateTime,
  outcome: backendOutcomeSchema.nullable(),
  valueNum: z.number().nullable(),
  unit: z.string().nullable(),
  /** SHED: {stage, observedDirectly}. 그 밖의 항목은 [백엔드 확인 필요] */
  detail: json.nullish(),
  memo: z.string().nullable(),
  reasonCode: skipReasonCodeSchema.nullable(),
  photo: z.object({ fileId: id, url: z.string() }).nullable(),
  standardVersionLabel: z.string().nullish(),
  revisionNo: z.number().int(),
  deletedAt: dateTime.nullable(),
  restorableUntil: dateTime.nullish(),
});
export type BackendRecord = z.infer<typeof backendRecordSchema>;

/** RevisionResponse (정정 이력 한 줄) */
export const backendRevisionSchema = z.object({
  id,
  changeType: z.enum(["EDIT", "RESULT_ADDED", "DELETE", "RESTORE"]),
  changedFields: z.array(z.string()),
  before: json.nullish(),
  after: json.nullish(),
  createdAt: dateTime,
});
export type BackendRevision = z.infer<typeof backendRevisionSchema>;

/** GET /records/{id} (RecordDetailResponse) */
export const backendRecordDetailSchema = z.object({
  record: backendRecordSchema,
  revisions: z.array(backendRevisionSchema).default([]),
});

/** 기록 생성·정정·삭제 뒤 바뀐 루틴 (RoutineUpdatedResponse) */
export const backendRoutineUpdatedSchema = z.object({
  routineId: id,
  nextDueAt: dateTime.nullable(),
});

/** POST /records·PATCH /records/{id}·POST /records/{id}/restore (RecordMutationResponse) */
export const backendRecordMutationSchema = z.object({
  record: backendRecordSchema,
  routineUpdated: backendRoutineUpdatedSchema.nullish(),
});

/** DELETE /records/{id} (DeleteRecordResponse) */
export const backendRecordDeleteSchema = z.object({
  recordId: id,
  deletedAt: dateTime,
  restorableUntil: dateTime,
  routineUpdated: backendRoutineUpdatedSchema.nullish(),
});

/** GET /records 한 줄 (RecordListItemResponse). 요약형이라 사진 주소·정정 이력이 없다 */
export const backendRecordListItemSchema = z.object({
  id,
  petId: id,
  petName: z.string(),
  itemCode: z.string(),
  itemName: z.string(),
  recordType: backendRecordTypeSchema,
  occurredAt: dateTime,
  timePrecision: timePrecisionSchema,
  createdAt: dateTime,
  outcome: backendOutcomeSchema.nullable(),
  needsResult: z.boolean(),
  valueNum: z.number().nullable(),
  unit: z.string().nullable(),
  detailSummary: z.string().nullish(),
  memoPreview: z.string().nullable(),
  reasonCode: skipReasonCodeSchema.nullable(),
  hasPhoto: z.boolean(),
  isEdited: z.boolean(),
  source: z.string(),
  deletedAt: dateTime.nullable(),
});
export type BackendRecordListItem = z.infer<typeof backendRecordListItemSchema>;

/** GET /records (RecordListResponse). occurredAt DESC, id DESC 커서 */
export const backendRecordListSchema = z.object({
  items: z.array(backendRecordListItemSchema),
  nextCursor: z.string().nullable(),
  lastFeeding: z
    .object({ petId: id, recordId: id, occurredAt: dateTime, outcome: backendOutcomeSchema })
    .nullish(),
});

/** GET /records 조건 */
export type BackendRecordQuery = {
  petId?: number;
  /** 쉼표로 이은 itemCode */
  itemCodes?: string;
  recordType?: "DONE" | "SKIPPED";
  from?: string;
  to?: string;
  includeDeleted?: boolean;
  cursor?: string;
  /** 1~50 */
  size?: number;
};

/** POST /records (CreateRecordRequest) */
export type BackendRecordCreate = {
  clientRequestId: string;
  petId: number;
  itemCode: string;
  occurredAt: string;
  timePrecision?: "EXACT" | "DATE_ONLY" | null;
  outcome?: BackendOutcome | null;
  valueNum?: number | null;
  detail?: Record<string, unknown> | null;
  memo?: string | null;
  photoFileId?: number | null;
  uxDurationMs?: number | null;
};

/** PATCH /records/{id} (UpdateRecordRequest). revisionNo로 낙관적 잠금 */
export type BackendRecordUpdate = { revisionNo: number } & Partial<
  Pick<
    BackendRecordCreate,
    "occurredAt" | "timePrecision" | "outcome" | "valueNum" | "detail" | "memo" | "photoFileId"
  >
>;

// ── 관리 가이드라인 ───────────────────────────────────────

/** CareItemStandard */
export const backendCareItemStandardSchema = z.object({
  careItemCode: z.string(),
  careItemName: z.string(),
  defaultCycleDays: z.number().int(),
  minDays: z.number().int(),
  maxDays: z.number().int(),
  /** false면 종 기본 항목이지만 처음엔 꺼진 채로 만들어진다 (크레 FEED_INSECT·UVB_LAMP 등) */
  defaultEnabled: z.boolean(),
  /** OX·FEED·WEIGHT */
  recordType: z.string().nullish(),
  /** 급여형이면 DIET·INSECT */
  feedResultSet: z.string().nullish(),
  defaultFoodName: z.string().nullish(),
  /** VET_SOURCE·TEAM_JUDGMENT·TEXTBOOK. '권고/참고 정보' 대응은 [백엔드 확인 필요] */
  evidenceLevel: z.string().nullish(),
  /** "RVC, RSPCA"처럼 쉼표로 이은 출처 */
  sourceRefs: z.string().nullish(),
  description: z.string().nullish(),
});
export type BackendCareItemStandard = z.infer<typeof backendCareItemStandardSchema>;

/** GET /species/{id}/care-standards (SpeciesCareStandardsResult) */
export const backendCareStandardsSchema = z.object({
  guidelineVersion: z.string(),
  speciesId: id,
  speciesCode: z.string(),
  speciesName: z.string(),
  /** JUVENILE·ADULT에 더해 UNKNOWN(appliedLifeStage=JUVENILE)이 온다. 표에는 UNKNOWN을 빼고 보인다 */
  lifeStages: z.array(
    z.object({
      lifeStage: z.string(),
      appliedLifeStage: z.string().nullish(),
      careItems: z.array(backendCareItemStandardSchema).default([]),
    }),
  ),
});
export type BackendCareStandards = z.infer<typeof backendCareStandardsSchema>;

// ── 파일 ──────────────────────────────────────────────────

/** POST /files 응답 data (스웨거 예시 값 기준. 스키마는 ApiResponseBody라 칸이 명시돼 있지 않다) */
export const backendFileSchema = z.object({
  id,
  url: z.string(),
  purpose: z.string().nullish(),
  contentType: z.string().nullish(),
  sizeBytes: z.number().int().nullish(),
  width: z.number().int().nullish(),
  height: z.number().int().nullish(),
  status: z.string().nullish(),
  tempExpiresAt: dateTime.nullish(),
});

/** GET /files/{id} 응답 data (10분 동안 쓸 수 있는 주소) */
export const backendFileUrlSchema = z.object({
  url: z.string(),
  expiresAt: dateTime.nullish(),
  contentType: z.string().nullish(),
});

// ── 서버 상태 ─────────────────────────────────────────────

/** GET /health (HealthResponse). 봉투 없이 바로 온다. 503이면 status가 UP이 아니다 */
export const backendHealthSchema = z.object({ status: z.string() });
