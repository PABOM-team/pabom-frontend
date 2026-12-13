import ky from "ky";
import { describe, expect, it } from "vitest";
import { getErrorMessage, isPhotoLimitError, PHOTO_LIMIT_MESSAGE } from "./errors";

/** 백엔드 오류 응답을 받은 ky 오류를 만든다 */
async function httpError(status: number, code: string, message: string) {
  const body = JSON.stringify({ resultType: "FAIL", error: { code, message } });
  const client = ky.create({
    retry: 0,
    fetch: async () =>
      new Response(body, { status, headers: { "Content-Type": "application/json" } }),
  });
  return client.get("https://api.test/files").catch((error: unknown) => error);
}

describe("사진 보유 한도 (PHOTO_LIMIT_EXCEEDED)", () => {
  it("한도 오류를 알아보고, 이유와 할 수 있는 일을 알려 준다", async () => {
    const error = await httpError(409, "PHOTO_LIMIT_EXCEEDED", "사진 보유 한도를 초과했습니다.");
    expect(isPhotoLimitError(error)).toBe(true);
    expect(getErrorMessage(error)).toBe(PHOTO_LIMIT_MESSAGE);
    expect(PHOTO_LIMIT_MESSAGE).toContain("200장");
  });

  it("다른 오류는 한도 오류로 보지 않고 서버 문구를 그대로 쓴다", async () => {
    const error = await httpError(409, "CONFLICT", "이미 있어요.");
    expect(isPhotoLimitError(error)).toBe(false);
    expect(getErrorMessage(error)).toBe("이미 있어요.");
  });
});
