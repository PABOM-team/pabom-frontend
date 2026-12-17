import { z } from "zod";
import { backendOutcomeSchema, backendRecordTypeSchema, OUTCOME_CODE } from "./backend";
import type { Intake } from "./care";
import { lifeStageIdOf, petResponseSchema, sexSchema, type Certainty, type Sex } from "./pet";
import { LIFE_STAGE_UNKNOWN, LIFE_STAGES } from "./species";

/**
 * 인계 카드 (backend PR #98·#100 · 스웨거 Handover 태그).
 * 보내는 사람이 개체 하나의 정보를 링크 하나로 넘기고, 받는 사람이 그대로 자기 개체로 등록한다.
 * 링크는 만든 때부터 7일 동안 한 번만 쓸 수 있고, 같은 개체의 카드를 새로 만들면 앞 카드는 취소된다.
 * 코드(링크 끝 12자)를 아는 사람은 누구나 볼 수 있으니 통계·로그에 남기지 않는다
 */

const id = z.number().int();
const date = z.iso.date();
/** 백엔드 시각은 +09:00 오프셋이 붙어 온다 */
const dateTime = z.iso.datetime({ offset: true, local: true });

export const HANDOVER_STATUSES = ["ACTIVE", "ACCEPTED", "EXPIRED", "REVOKED"] as const;
const statusSchema = z.enum(HANDOVER_STATUSES);
export type HandoverStatus = z.infer<typeof statusSchema>;

/**
 * 넘길 최근 기록 범위(일). 0은 '넘기지 않음' (Figma T01 1/2 칩 · 기본값).
 * 0은 기록이 없어도 카드를 만들 수 있게 백엔드 #107 에 요청해 둔 값이다
 */
export const HANDOVER_RECORD_DAYS_NONE = 0;
export const HANDOVER_RECORD_DAYS = [HANDOVER_RECORD_DAYS_NONE, 14, 28] as const;
export type HandoverRecordDays = (typeof HANDOVER_RECORD_DAYS)[number];
export const HANDOVER_RECORD_DAYS_MAX = 28;
/** 대표 사진 말고 사진첩에서 더 고를 수 있는 사진 수 */
export const HANDOVER_PHOTO_MAX = 10;
/** 링크를 쓸 수 있는 날 수 */
export const HANDOVER_VALID_DAYS = 7;

// ── 경로 ─────────────────────────────────────────────────

const CODE = "[A-Za-z0-9_-]{12}";
const CODE_PATTERN = new RegExp(`^${CODE}$`);
const PATH_PATTERN = new RegExp(`^/h/${CODE}(/accept)?$`);

export const isHandoverCode = (code: string | null | undefined): code is string =>
  Boolean(code && CODE_PATTERN.test(code));

/** 미리보기 주소. 백엔드가 주는 공유 링크({웹 주소}/h/{code})와 같은 경로 */
export const handoverPath = (code: string) => `/h/${code}`;
/** 카드로 등록하는 화면 */
export const handoverAcceptPath = (code: string) => `/h/${code}/accept`;

/** 로그인·약관 동의 뒤 돌아갈 곳이 인계 카드인지. 새 회원은 이때만 개체 등록 대신 그 카드로 보낸다 */
export const isHandoverPath = (path: string | null | undefined): path is string =>
  Boolean(path && PATH_PATTERN.test(path));

/** 웹 미리보기에서 같은 카드를 앱으로 여는 주소. 개발 서버 카드는 파봄(dev) 앱이 연다 */
export const handoverAppLink = (code: string, env: "prod" | "dev") =>
  `${env === "prod" ? "pabom" : "pabom-dev"}://h/${code}`;

// ── 만들기 ───────────────────────────────────────────────

export type HandoverDraft = {
  /** 분양일. 오늘이거나 앞으로의 날짜 */
  handoverDate: string;
  routines: boolean;
  recordDays: HandoverRecordDays;
  /** 사진첩에서 고른 사진의 파일 ID (고른 순서) */
  photoIds: string[];
  nickname: boolean;
};

export type HandoverCreateBody = {
  petId: number;
  handoverDate: string;
  share: { routines: boolean; recordDays: HandoverRecordDays; photoIds: number[] };
  shareSenderNickname: boolean;
  /** '이대로 만들기'를 누르는 것이 동의다 (Figma T01 2/2) */
  consentAgreed: true;
};

export const toHandoverCreate = (petId: string, draft: HandoverDraft): HandoverCreateBody => ({
  petId: Number(petId),
  handoverDate: draft.handoverDate,
  share: {
    routines: draft.routines,
    recordDays: draft.recordDays,
    photoIds: draft.photoIds.slice(0, HANDOVER_PHOTO_MAX).map(Number),
  },
  shareSenderNickname: draft.nickname,
  consentAgreed: true,
});

/**
 * 요청 ID 를 본문마다 하나씩 준다. 같은 내용을 다시 보내면 같은 ID 라 두 번 만들어지지 않고,
 * 내용을 바꾸면 새 ID 다 (백엔드는 같은 ID 에 다른 본문이 오면 400)
 */
export function createRequestIds(newId: () => string) {
  let last: { body: string; id: string } | null = null;
  return (body: unknown) => {
    const key = JSON.stringify(body);
    if (last?.body !== key) last = { body: key, id: newId() };
    return last.id;
  };
}

/** POST /handover-cards */
export const handoverCreatedSchema = z
  .object({
    code: z.string(),
    url: z.url(),
    expiresAt: dateTime,
    snapshotPreview: z.object({
      routinesCount: z.number().int(),
      historyCount: z.number().int(),
      hasPhoto: z.boolean(),
      photoCount: z.number().int(),
    }),
  })
  .transform(({ snapshotPreview, ...card }) => ({ ...card, counts: snapshotPreview }));
export type HandoverCreated = z.output<typeof handoverCreatedSchema>;

// ── 미리보기 ─────────────────────────────────────────────

const INTAKE_OF = Object.fromEntries(
  Object.entries(OUTCOME_CODE).map(([intake, code]) => [code, intake]),
) as Record<z.infer<typeof backendOutcomeSchema>, Intake>;

/** 인계 API 는 항목 코드 없이 이름만 준다. 그림·묶음을 고르려고 이름으로 코드를 찾는다 */
const CODE_OF_NAME: readonly [RegExp, string][] = [
  [/곤충/, "FEED_INSECT"],
  [/급여|먹이/, "FEED"],
  [/분무/, "MIST"],
  [/체중|몸무게/, "WEIGHT"],
  [/탈피/, "SHED_CHECK"],
  [/습식|은신처/, "HUMID_HIDE"],
  [/비타민/, "MULTIVITAMIN"],
  [/UVB|램프/i, "UVB_LAMP"],
  [/청소/, "CLEAN"],
  [/메모/, "MEMO"],
  [/물/, "WATER"],
];
export const careItemCodeOfName = (name: string) =>
  CODE_OF_NAME.find(([pattern]) => pattern.test(name))?.[1] ?? name;

const previewRoutineSchema = z
  .object({
    itemName: z.string(),
    intervalDays: z.number().int().nullish(),
    intervalText: z.string().nullish(),
  })
  .transform((raw) => ({
    careItem: careItemCodeOfName(raw.itemName),
    careItemName: raw.itemName,
    intervalDays: raw.intervalDays ?? null,
    intervalText: raw.intervalText ?? null,
  }));
export type HandoverRoutine = z.output<typeof previewRoutineSchema>;

const previewRecordSchema = z
  .object({
    date,
    occurredAt: dateTime,
    itemName: z.string(),
    outcome: backendRecordTypeSchema,
    feedingOutcome: backendOutcomeSchema.nullish(),
    valueNum: z.number().nullish(),
    unit: z.string().nullish(),
  })
  .transform((raw) => ({
    date: raw.date,
    occurredAt: raw.occurredAt,
    careItem: careItemCodeOfName(raw.itemName),
    careItemName: raw.itemName,
    skipped: raw.outcome === "SKIPPED",
    intake: raw.feedingOutcome ? INTAKE_OF[raw.feedingOutcome] : null,
    value: raw.valueNum ?? null,
    unit: raw.unit ?? null,
  }));
export type HandoverRecord = z.output<typeof previewRecordSchema>;

const previewPetSchema = z.object({
  name: z.string(),
  species: z.object({ id, commonName: z.string() }),
  morph: z.string().nullish(),
  hatchedOn: date.nullish(),
  lifeStage: z.object({
    id: id.nullish(),
    name: z.string().nullish(),
    certainty: z.enum(["CONFIRMED", "ESTIMATED", "UNKNOWN"]),
  }),
  sex: z.enum(["MALE", "FEMALE", "UNKNOWN"]),
});

const toPreviewPet = (raw: z.infer<typeof previewPetSchema>) => {
  const stage =
    raw.lifeStage.certainty === "UNKNOWN"
      ? undefined
      : LIFE_STAGES.find((s) => s.id === raw.lifeStage.id);
  return {
    name: raw.name,
    speciesName: raw.species.commonName,
    morph: raw.morph ?? null,
    hatchedOn: raw.hatchedOn ?? null,
    lifeStageCode: stage?.code ?? LIFE_STAGE_UNKNOWN.code,
    stageUncertain: raw.lifeStage.certainty === "ESTIMATED",
    sex: sexSchema.parse(raw.sex.toLowerCase()) as Sex,
  };
};
export type HandoverPet = ReturnType<typeof toPreviewPet>;

/** 왜 등록할 수 없는지. 모르는 값이 와도 화면은 열리게 한다 */
const cannotAcceptSchema = z
  .enum(["LOGIN_REQUIRED", "SELF", "NOT_ACTIVE"])
  .nullish()
  .transform((reason) => reason ?? null);

const activePreviewSchema = z
  .object({
    code: z.string(),
    status: z.literal("ACTIVE"),
    expiresAt: dateTime,
    handoverDate: date,
    senderNickname: z.string().nullish(),
    pet: previewPetSchema,
    photo: z.object({ url: z.string().nullish() }).nullish(),
    /** null 이면 체크 리스트를 넘기지 않은 카드 */
    routines: z.array(previewRoutineSchema).nullish(),
    recordDays: z.number().int(),
    history: z.array(previewRecordSchema).default([]),
    photos: z.array(z.object({ photoId: id, url: z.string().nullish() })).default([]),
    canAccept: z.boolean(),
    cannotAcceptReason: cannotAcceptSchema,
  })
  .transform((raw) => ({
    status: raw.status,
    expiresAt: raw.expiresAt,
    handoverDate: raw.handoverDate,
    senderNickname: raw.senderNickname?.trim() || null,
    pet: toPreviewPet(raw.pet),
    photoUrl: raw.photo?.url ?? null,
    routines: raw.routines ?? null,
    recordDays: raw.recordDays,
    /** 최근 것부터 */
    records: raw.history,
    photos: raw.photos.flatMap((photo) =>
      photo.url ? [{ id: String(photo.photoId), url: photo.url }] : [],
    ),
    canAccept: raw.canAccept,
    cannotAcceptReason: raw.cannotAcceptReason,
  }));
export type HandoverActivePreview = z.output<typeof activePreviewSchema>;

/** 쓸 수 없는 카드는 개체 정보 없이 상태만 온다 */
const inactivePreviewSchema = z.object({
  status: z.enum(["ACCEPTED", "EXPIRED", "REVOKED"]),
  expiresAt: dateTime,
});

/** GET /handover-cards/{code} */
export const handoverPreviewSchema = z.union([activePreviewSchema, inactivePreviewSchema]);
export type HandoverPreview = z.output<typeof handoverPreviewSchema>;

// ── 카드로 등록 ──────────────────────────────────────────

export type HandoverAcceptDraft = {
  name: string;
  hatchedOn: string | null;
  /** juvenile · adult · unknown */
  lifeStageCode: string;
  acquiredOn: string;
  importRoutines: boolean;
};

/**
 * 카드 내용으로 미리 채운 등록 칸. 분양일이 아직 오지 않았으면 오늘로 둔다
 * (백엔드가 데려온 날로 앞날을 받지 않는다)
 */
export const acceptDraftOf = (card: HandoverActivePreview, today: string): HandoverAcceptDraft => ({
  name: card.pet.name,
  hatchedOn: card.pet.hatchedOn,
  lifeStageCode: card.pet.lifeStageCode,
  acquiredOn: card.handoverDate > today ? today : card.handoverDate,
  importRoutines: Boolean(card.routines?.length),
});

export type HandoverAcceptBody = {
  name: string;
  hatchedOn: string | null;
  stageCertainty: Certainty;
  lifeStageId: number | null;
  acquiredOn: string;
  importRoutines: boolean;
};

/** 보낸 분이 '정확하지 않아요'로 둔 단계는 바꾸지 않는 한 그대로 추정으로 넘긴다 */
export function toHandoverAccept(
  draft: HandoverAcceptDraft,
  pet: Pick<HandoverPet, "lifeStageCode" | "stageUncertain">,
): HandoverAcceptBody {
  const lifeStageId = lifeStageIdOf(draft.lifeStageCode);
  const kept = draft.lifeStageCode === pet.lifeStageCode && pet.stageUncertain;
  return {
    name: draft.name.trim(),
    hatchedOn: draft.hatchedOn,
    stageCertainty: lifeStageId === null ? "UNKNOWN" : kept ? "ESTIMATED" : "CONFIRMED",
    lifeStageId,
    acquiredOn: draft.acquiredOn,
    importRoutines: draft.importRoutines,
  };
}

/** POST /handover-cards/{code}/accept */
export const handoverAcceptedSchema = z.object({
  pet: petResponseSchema,
  routinesImported: z.boolean(),
});

// ── 보낸 카드 ────────────────────────────────────────────

const sentCardSchema = z
  .object({
    code: z.string(),
    /** 사용 전 카드만 링크가 있다 */
    url: z.string().nullish(),
    pet: z.object({ id, name: z.string(), photoUrl: z.string().nullish() }),
    status: statusSchema,
    share: z.object({
      routines: z.boolean(),
      recordDays: z.number().int(),
      photoCount: z.number().int(),
    }),
    shareSenderNickname: z.boolean(),
    createdAt: dateTime,
    expiresAt: dateTime,
  })
  .transform((raw) => ({
    code: raw.code,
    url: raw.url ?? null,
    petId: String(raw.pet.id),
    petName: raw.pet.name,
    photoUrl: raw.pet.photoUrl ?? null,
    status: raw.status,
    scope: { ...raw.share, nickname: raw.shareSenderNickname },
    createdAt: raw.createdAt,
    expiresAt: raw.expiresAt,
  }));
export type HandoverCard = z.output<typeof sentCardSchema>;

/** GET /handover-cards */
export const handoverCardListSchema = z
  .object({ items: z.array(sentCardSchema) })
  .transform(({ items }) => items);
