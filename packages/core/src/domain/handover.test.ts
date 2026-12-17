import { describe, expect, it } from "vitest";
import {
  acceptDraftOf,
  careItemCodeOfName,
  createRequestIds,
  handoverCardListSchema,
  handoverPreviewSchema,
  isHandoverPath,
  toHandoverAccept,
  toHandoverCreate,
  type HandoverActivePreview,
} from "./handover";

const activeRaw = {
  code: "Ab3_xY-9kLmN",
  status: "ACTIVE",
  expiresAt: "2026-10-16T14:20:00+09:00",
  handoverDate: "2026-10-12",
  senderNickname: null,
  pet: {
    name: "모찌",
    species: { id: 1, commonName: "크레스티드 게코" },
    morph: "달마시안",
    hatchedOn: null,
    lifeStage: { id: 2, name: "어린 개체", certainty: "ESTIMATED" },
    sex: "UNKNOWN",
  },
  photo: null,
  routines: [
    {
      itemName: "급여",
      intervalDays: 1,
      intervalText: "매일",
      reviewLabel: null,
      versionLabel: "v1",
    },
  ],
  recordDays: 14,
  historyCount: 1,
  history: [
    {
      date: "2026-10-08",
      occurredAt: "2026-10-08T20:20:00+09:00",
      itemName: "급여",
      outcome: "DONE",
      feedingOutcome: "EATING_TRACE_FOUND",
      valueNum: null,
      unit: null,
    },
  ],
  photos: [
    { photoId: 7, url: "https://example.com/7.jpg" },
    { photoId: 8, url: null },
  ],
  canAccept: false,
  cannotAcceptReason: "LOGIN_REQUIRED",
};

const active = () => handoverPreviewSchema.parse(activeRaw) as HandoverActivePreview;

describe("handoverPreviewSchema", () => {
  it("볼 수 있는 카드를 화면 모양으로 바꾼다", () => {
    const card = active();
    expect(card.pet).toMatchObject({
      name: "모찌",
      lifeStageCode: "juvenile",
      stageUncertain: true,
    });
    expect(card.records[0]).toMatchObject({
      careItem: "FEED",
      intake: "trace_found",
      skipped: false,
    });
    expect(card.photos).toEqual([{ id: "7", url: "https://example.com/7.jpg" }]);
  });

  it("쓸 수 없는 카드는 상태만 온다", () => {
    const raw = {
      code: "Ab3_xY-9kLmN",
      status: "EXPIRED",
      expiresAt: "2026-10-16T14:20:00+09:00",
      canAccept: false,
      cannotAcceptReason: "NOT_ACTIVE",
    };
    expect(handoverPreviewSchema.parse(raw)).toEqual({
      status: "EXPIRED",
      expiresAt: "2026-10-16T14:20:00+09:00",
    });
  });
});

it("인계 카드 경로만 돌아갈 곳으로 받는다", () => {
  expect(isHandoverPath("/h/Ab3_xY-9kLmN")).toBe(true);
  expect(isHandoverPath("/h/Ab3_xY-9kLmN/accept")).toBe(true);
  expect(isHandoverPath("/h/short")).toBe(false);
  expect(isHandoverPath("/h/Ab3_xY-9kLmN/../../home")).toBe(false);
  expect(isHandoverPath("//evil.example/h/Ab3_xY-9kLmN")).toBe(false);
  expect(isHandoverPath(null)).toBe(false);
});

it("항목 이름으로 코드를 찾는다", () => {
  expect(careItemCodeOfName("급여")).toBe("FEED");
  expect(careItemCodeOfName("곤충 급여")).toBe("FEED_INSECT");
  expect(careItemCodeOfName("탈피 확인")).toBe("SHED_CHECK");
  expect(careItemCodeOfName("습식 은신처 적시기")).toBe("HUMID_HIDE");
  expect(careItemCodeOfName("물 갈기")).toBe("WATER");
  expect(careItemCodeOfName("처음 보는 항목")).toBe("처음 보는 항목");
});

it("같은 내용을 다시 보내면 같은 요청 ID, 바꾸면 새 ID", () => {
  let n = 0;
  const idOf = createRequestIds(() => `id-${++n}`);
  expect(idOf({ a: 1 })).toBe("id-1");
  expect(idOf({ a: 1 })).toBe("id-1");
  expect(idOf({ a: 2 })).toBe("id-2");
});

it("만들기 본문을 백엔드 모양으로 바꾼다", () => {
  expect(
    toHandoverCreate("12", {
      handoverDate: "2026-10-09",
      routines: true,
      recordDays: 28,
      photoIds: ["7", "9"],
      nickname: false,
    }),
  ).toEqual({
    petId: 12,
    handoverDate: "2026-10-09",
    share: { routines: true, recordDays: 28, photoIds: [7, 9] },
    shareSenderNickname: false,
    consentAgreed: true,
  });
});

describe("카드로 등록", () => {
  it("분양일이 앞날이면 데려온 날을 오늘로 둔다", () => {
    expect(acceptDraftOf(active(), "2026-10-10").acquiredOn).toBe("2026-10-10");
    expect(acceptDraftOf(active(), "2026-10-13").acquiredOn).toBe("2026-10-12");
  });

  it("단계를 그대로 두면 추정, 바꾸면 확정, 모르면 단계 없이 보낸다", () => {
    const card = active();
    const draft = acceptDraftOf(card, "2026-10-13");
    expect(toHandoverAccept(draft, card.pet)).toMatchObject({
      lifeStageId: 2,
      stageCertainty: "ESTIMATED",
    });
    expect(toHandoverAccept({ ...draft, lifeStageCode: "adult" }, card.pet)).toMatchObject({
      lifeStageId: 3,
      stageCertainty: "CONFIRMED",
    });
    expect(toHandoverAccept({ ...draft, lifeStageCode: "unknown" }, card.pet)).toMatchObject({
      lifeStageId: null,
      stageCertainty: "UNKNOWN",
    });
  });
});

it("보낸 카드 목록을 읽는다", () => {
  const [card] = handoverCardListSchema.parse({
    items: [
      {
        code: "Ab3_xY-9kLmN",
        url: null,
        pet: { id: 12, name: "모찌", photoUrl: null },
        status: "ACCEPTED",
        handoverDate: "2026-10-09",
        share: { routines: true, recordDays: 14, photoCount: 0 },
        shareSenderNickname: false,
        createdAt: "2026-10-09T14:20:00+09:00",
        expiresAt: "2026-10-16T14:20:00+09:00",
        viewCount: 2,
        acceptedAt: "2026-10-10T10:00:00+09:00",
        revokedAt: null,
      },
    ],
  });
  expect(card).toMatchObject({ petName: "모찌", status: "ACCEPTED", url: null });
});
