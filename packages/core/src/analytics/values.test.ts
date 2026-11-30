import { expect, it } from "vitest";
import { appEnvOf, careItemValue, failReason, isTaskOverdue, yesNo } from "./values";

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
