import { describe, expect, it } from "vitest";
import type { HandoverRecord } from "../domain/handover";
import {
  countRecordsWithin,
  groupHandoverRecords,
  handoverExpiry,
  handoverImportLine,
  handoverRecordPeriod,
  handoverRecordTitle,
  handoverRoutinesLine,
  handoverScopeLine,
  recordDaysLabel,
  summarizeHandoverRecords,
} from "./handover";

const record = (over: Partial<HandoverRecord>): HandoverRecord => ({
  date: "2026-10-08",
  occurredAt: "2026-10-08T20:20:00+09:00",
  careItem: "MIST",
  careItemName: "분무",
  skipped: false,
  intake: null,
  value: null,
  unit: null,
  ...over,
});

it("오늘을 넣어 2주·4주 안의 기록만 센다", () => {
  const times = ["2026-10-08T09:00:00", "2026-09-25T09:00:00", "2026-09-24T09:00:00"];
  expect(countRecordsWithin(times, 14, "2026-10-08")).toBe(2);
  expect(countRecordsWithin(times, 28, "2026-10-08")).toBe(3);
});

it("남은 날과 마지막 날 닫히는 시각을 알린다", () => {
  const at = "2026-10-16T14:20:00";
  expect(handoverExpiry(at, new Date("2026-10-12T09:00:00"))).toEqual({
    strong: "4일 남았어요",
    rest: "10월 16일까지 볼 수 있어요",
  });
  expect(handoverExpiry(at, new Date("2026-10-16T09:00:00"))).toEqual({
    strong: "오늘까지 볼 수 있어요",
    rest: "오후 2:20에 닫혀요",
  });
});

it("기록 기간은 만든 날까지다", () => {
  expect(handoverRecordPeriod({ expiresAt: "2026-10-15T14:20:00", recordDays: 14 })).toBe(
    "9월 25일 ~ 10월 8일",
  );
});

it("체크 리스트와 넘긴 범위를 한 줄로 적는다", () => {
  const item = (careItemName: string, intervalDays: number) => ({ careItemName, intervalDays });
  expect(handoverRoutinesLine([item("급여", 1), item("분무", 2), item("체중", 14)])).toBe(
    "급여 매일 · 분무 2일마다 외 1개",
  );
  expect(
    handoverScopeLine({ routines: true, recordDays: 14, photoCount: 3, nickname: false }),
  ).toBe("기본 정보 · 분양일 · 체크 리스트 · 최근 2주 기록 · 사진 3장");
});

it("최근 기록을 넘기지 않으면 칩은 '넘기지 않음', 넘긴 범위 줄에서는 뺀다", () => {
  expect([0, 14, 28].map(recordDaysLabel)).toEqual(["넘기지 않음", "최근 2주", "최근 4주"]);
  expect(handoverScopeLine({ routines: false, recordDays: 0, photoCount: 0, nickname: true })).toBe(
    "기본 정보 · 분양일 · 내 닉네임",
  );
});

it("체크 리스트를 넘기지 않은 카드는 개체만 말한다", () => {
  const pet = { name: "모찌" } as never;
  expect(handoverImportLine({ pet, routines: null }, "그대로")).toBe(
    "모찌가 그대로 내 파봄에 들어가요",
  );
});

describe("summarizeHandoverRecords", () => {
  const lineOf = (records: HandoverRecord[], days = 14) =>
    summarizeHandoverRecords(records, days).map((row) => `${row.title}: ${row.line}`);

  it("급여는 관찰한 것만 센다", () => {
    const feed = { careItem: "FEED", careItemName: "급여" };
    expect(
      lineOf([
        record({ ...feed, intake: "trace_found" }),
        record({ ...feed, intake: "trace_not_found" }),
        record({ ...feed, intake: "unobserved" }),
        record({ ...feed, skipped: true }),
      ]),
    ).toEqual(["급여: 2번 중 1번 먹었어요"]);
  });

  it("체중은 처음 잰 값과 견준다", () => {
    const weight = { careItem: "WEIGHT", careItemName: "체중", unit: "g" };
    expect(
      lineOf([
        record({ ...weight, value: 18.2 }),
        record({ ...weight, value: 17.6, date: "2026-10-01" }),
      ]),
    ).toEqual(["체중 18.2 g: 1주 전보다 0.6 g 늘었어요"]);
  });

  it("O/X 항목은 횟수를, 날마다 했으면 매일로 적는다", () => {
    expect(lineOf([record({}), record({ date: "2026-10-07" })])).toEqual(["분무: 2번 했어요"]);
    expect(lineOf([record({}), record({ date: "2026-10-07" })], 2)).toEqual(["분무: 매일 했어요"]);
    expect(lineOf([record({ skipped: true })])).toEqual(["분무: 1번 건너뛰었어요"]);
  });
});

it("기록을 날짜로 묶고 제목을 붙인다", () => {
  const groups = groupHandoverRecords([record({}), record({ date: "2026-10-07" })]);
  expect(groups.map((g) => g.heading)).toEqual(["10월 8일 목요일", "10월 7일 수요일"]);
  expect(
    handoverRecordTitle(record({ careItem: "FEED", careItemName: "급여", intake: "trace_found" })),
  ).toBe("급여 · 먹은 흔적 있음");
});
