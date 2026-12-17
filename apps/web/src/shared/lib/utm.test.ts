import { describe, expect, it } from "vitest";
import { campaignOf, utmQuery } from "./utm";

describe("campaignOf", () => {
  it("UTM 여섯 가지를 GA 이름으로 바꾼다", () => {
    expect(
      campaignOf(
        "?utm_source=instagram&utm_medium=cpc&utm_campaign=spring_sale&utm_id=abc.123&utm_term=gecko&utm_content=story1",
      ),
    ).toEqual({
      campaign_source: "instagram",
      campaign_medium: "cpc",
      campaign_name: "spring_sale",
      campaign_id: "abc.123",
      campaign_term: "gecko",
      campaign_content: "story1",
    });
  });

  it("UTM 이 아닌 값은 하나도 넘기지 않는다", () => {
    expect(
      campaignOf("?code=SECRET&state=S&next=/pets/1&gclid=G&utm_secret=x&UTM_SOURCE=x&memo=m"),
    ).toEqual({});
  });

  it.each([
    ["한글", "인스타 광고"],
    ["광고 도구의 기호", "2026_11|[신규] 게코-A (1+1)"],
    ["긴 광고 ID", "120210123456789012"],
    ["휴대폰 번호 모양이 든 긴 광고 ID", "1201012345678901"],
    ["앞에 숫자가 더 있는 광고 ID", "1201012345678"],
  ])("%s 값은 그대로 쓴다", (_, value) => {
    expect(campaignOf(`?utm_campaign=${encodeURIComponent(value)}`)).toEqual({
      campaign_name: value,
    });
  });

  it.each([
    ["이메일", "someone@example.com"],
    ["휴대폰 번호", "010-1234-5678"],
    ["붙여 쓴 휴대폰 번호", "01012345678"],
    ["글 속의 휴대폰 번호", "문의 010 1234 5678 로"],
    ["국가 번호를 붙인 휴대폰 번호", "+82 10-1234-5678"],
    ["주소", "https://pabom.app/auth/callback/kakao?code=1"],
    ["쿼리가 없는 주소", "https://pabom.app/pets/12"],
    ["다른 값을 이어 붙인 것", "x&code=1"],
    ["태그", "<script>"],
    ["빈 값", "   "],
    ["100자가 넘는 값", "a".repeat(101)],
  ])("%s 은 버린다", (_, value) => {
    expect(campaignOf(`?utm_source=ok&utm_term=${encodeURIComponent(value)}`)).toEqual({
      campaign_source: "ok",
    });
  });

  it("같은 이름이 여러 번 오면 처음 것을 쓴다", () => {
    expect(campaignOf("?utm_source=first&utm_source=second")).toEqual({ campaign_source: "first" });
  });

  it("깨진 주소에서도 예외가 없다", () => {
    expect(() => campaignOf("?utm_source=%E0%A4%A")).not.toThrow();
    expect(campaignOf("")).toEqual({});
  });
});

describe("utmQuery", () => {
  it("UTM 만 남겨 다시 주소로 만든다", () => {
    expect(
      utmQuery({ utm_source: "insta gram", utm_campaign: "봄", code: "SECRET", next: "/pets/1" }),
    ).toBe("?utm_source=insta+gram&utm_campaign=%EB%B4%84");
  });

  it("여러 번 온 값은 처음 것만, 개인정보로 보이면 버린다", () => {
    expect(utmQuery({ utm_source: ["a", "b"], utm_term: "someone@example.com" })).toBe(
      "?utm_source=a",
    );
  });

  it("UTM 이 없으면 빈 글자다", () => {
    expect(utmQuery({ code: "SECRET", utm_source: undefined })).toBe("");
  });
});
