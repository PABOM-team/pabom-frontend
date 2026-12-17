import { expect, it } from "vitest";
import {
  appEnvOf,
  careItemValue,
  daysSince,
  durationSec,
  failReason,
  isTaskOverdue,
  petCountBand,
  reminderTimeValue,
  skipReasonValue,
  yesNo,
} from "./values";

it("참·거짓은 웹과 앱이 같은 글자로 보낸다", () => {
  expect([yesNo(true), yesNo(false)]).toEqual(["yes", "no"]);
});

it("항목 코드는 정해진 모양만 보낸다", () => {
  expect(careItemValue("FEED_INSECT")).toBe("FEED_INSECT");
  ["feed", "급여", "", "A".repeat(41), "WEIGHT 12g", "WEIGHT\n12"].forEach((code) =>
    expect(careItemValue(code)).toBe("OTHER"),
  );
});

it("실패 이유에 오류 문구가 섞이지 않는다", () => {
  expect(failReason({ code: "PET_LIMIT", offline: false })).toBe("PET_LIMIT");
  expect(failReason({ code: "PET_LIMIT", offline: true })).toBe("offline");
  expect(failReason({ code: "콩이를 등록하지 못했어요", offline: false })).toBe("unknown");
  expect(failReason({ code: null, offline: false })).toBe("unknown");
  expect(failReason({ code: undefined, offline: false })).toBe("unknown");
});

it("지난 할 일은 화면과 같은 기준이다", () => {
  expect(isTaskOverdue({ state: "todo", originalDueOn: null, overdueDays: 2 })).toBe(true);
  // 미룬 할 일은 화면에서도 'n일 지남'으로 보이지 않는다
  expect(isTaskOverdue({ state: "todo", originalDueOn: "2026-11-28", overdueDays: 2 })).toBe(false);
  expect(isTaskOverdue({ state: "todo", originalDueOn: null, overdueDays: 0 })).toBe(false);
  expect(isTaskOverdue({ state: "done", originalDueOn: null, overdueDays: 2 })).toBe(false);
});

it("운영 API 주소만 prod 다", () => {
  expect(appEnvOf("https://api.pabom.app")).toBe("prod");
  ["https://dev.api.pabom.app", "", "http://localhost:3000"].forEach((url) =>
    expect(appEnvOf(url)).toBe("dev"),
  );
});

it.each([
  [0, 1000, 1],
  [0, 400, 0],
  [5000, 0, 0],
  [0, 2_000_000, 1800],
])("걸린 시간 durationSec(%i, %i) = %i 초", (start, end, sec) => {
  expect(durationSec(start, end)).toBe(sec);
});

it.each([
  [0, "0"],
  [1, "1"],
  [2, "2-3"],
  [3, "2-3"],
  [4, "4+"],
  [12, "4+"],
] as const)("개체 %i 마리는 %s 구간", (count, band) => {
  expect(petCountBand(count)).toBe(band);
});

it("건너뛰기 이유는 칩 코드만 보낸다", () => {
  expect(skipReasonValue("일정이 맞지 않음")).toBe("SCHEDULE");
  expect(skipReasonValue("개체 상태를 보고 쉬기로 함")).toBe("PET_CONDITION");
  expect(skipReasonValue("기타")).toBe("OTHER");
  expect(skipReasonValue(null)).toBe("none");
  expect(skipReasonValue("콩이가 아파서")).toBe("none");
});

it("가입 후 지난 날 수", () => {
  const now = Date.parse("2026-12-10T12:00:00+09:00");
  expect(daysSince("2026-12-01T13:00:00+09:00", now)).toBe(8);
  expect(daysSince("2026-12-11T00:00:00+09:00", now)).toBe(0);
  expect(daysSince("x", now)).toBe(0);
});

it("알림 시각은 시:분만", () => {
  expect(reminderTimeValue("21:30:00")).toBe("21:30");
  expect(reminderTimeValue("09:00")).toBe("09:00");
  expect(reminderTimeValue("9시")).toBe("other");
});
