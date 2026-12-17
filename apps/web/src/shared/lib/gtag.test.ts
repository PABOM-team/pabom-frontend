import { describe, expect, it, vi } from "vitest";
import {
  browserGtag,
  cleanReferrer,
  createGtagTransport,
  expiredGaCookies,
  RESET_KEY,
} from "./gtag";

const make = (over: Partial<Parameters<typeof createGtagTransport>[0]> = {}) => {
  const gtag = vi.fn();
  const storage = { setItem: vi.fn() };
  const transport = createGtagTransport({
    measurementId: "G-TEST",
    origin: "https://pabom.app",
    referrer: "",
    appEnv: "prod",
    campaign: {},
    gtag,
    storage,
    ...over,
  });
  return { gtag, storage, transport };
};

describe("createGtagTransport", () => {
  it("set 을 config 보다 먼저, 정리된 주소로 부른다", () => {
    const { gtag } = make();
    expect(gtag.mock.calls.map(([command]) => command)).toEqual(["js", "set", "config"]);
    expect(gtag.mock.calls[0]![1]).toBeInstanceOf(Date);
    expect(gtag.mock.calls[1]![1]).toEqual({
      page_location: "https://pabom.app/",
      page_title: "other",
      page_referrer: "",
      app_env: "prod",
    });
    expect(gtag.mock.calls[2]).toEqual([
      "config",
      "G-TEST",
      {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      },
    ]);
  });

  it("유입 캠페인은 주소가 아니라 config 로 넘긴다", () => {
    const { gtag } = make({ campaign: { campaign_source: "instagram", campaign_medium: "cpc" } });
    expect(gtag.mock.calls[2]![2]).toEqual({
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      campaign_source: "instagram",
      campaign_medium: "cpc",
    });
    expect(JSON.stringify(gtag.mock.calls[1])).not.toContain("instagram");
  });

  it("debug_mode 는 dev 에서만 있고 prod 에는 키도 없다", () => {
    expect(make({ appEnv: "dev" }).gtag.mock.calls[2]![2]).toHaveProperty("debug_mode", true);
    expect(make().gtag.mock.calls[2]![2]).not.toHaveProperty("debug_mode");
  });

  it("화면은 set 을 갱신한 뒤 page_view 를 보낸다", () => {
    const { gtag, transport } = make({ referrer: "https://www.naver.com/" });
    gtag.mockClear();
    transport.screen({ name: "pet_detail", path: "/pets/[petId]" });
    const page = { page_location: "https://pabom.app/pets/[petId]", page_title: "pet_detail" };
    expect(gtag.mock.calls).toEqual([
      ["set", { ...page, page_referrer: "https://www.naver.com/", app_env: "prod" }],
      ["event", "page_view", { ...page, app_env: "prod" }],
    ]);
  });

  it("이름 없는 화면은 주소만 갱신한다", () => {
    const { gtag, transport } = make();
    transport.screen({ name: "home", path: "/home" });
    gtag.mockClear();
    transport.screen(null);
    expect(gtag.mock.calls).toEqual([
      [
        "set",
        {
          page_location: "https://pabom.app/",
          page_title: "other",
          page_referrer: "",
          app_env: "prod",
        },
      ],
    ]);
  });

  it("이벤트에 지금 화면의 정리된 주소를 붙인다", () => {
    const { gtag, transport } = make();
    transport.screen({ name: "home", path: "/home" });
    gtag.mockClear();
    transport.event("task_postpone", { care_item: "FEED", app_env: "prod" });
    expect(gtag.mock.calls).toEqual([
      [
        "event",
        "task_postpone",
        {
          care_item: "FEED",
          app_env: "prod",
          page_location: "https://pabom.app/home",
          page_title: "home",
        },
      ],
    ]);
  });

  it("사용자 속성은 user_properties 로 보낸다", () => {
    const { gtag, transport } = make();
    gtag.mockClear();
    transport.userProperty("reminder_on", "yes");
    expect(gtag).toHaveBeenCalledWith("set", "user_properties", { reminder_on: "yes" });
  });

  it("탈퇴하면 다음에 지우라는 표시를 남긴다", () => {
    const { storage, transport } = make();
    transport.reset();
    expect(storage.setItem).toHaveBeenCalledWith(RESET_KEY, "1");
  });
});

describe("cleanReferrer", () => {
  it.each([
    ["https://www.naver.com/search?q=게코", "https://www.naver.com/"],
    ["https://notkakao.com/login", "https://notkakao.com/"],
    ["https://pf.kakao.com/_abc/chat", "https://pf.kakao.com/"],
    ["https://accounts.kakao.com/login?continue=x", ""],
    ["https://kauth.kakao.com/oauth?code=1", ""],
    ["https://accounts.google.com/o/oauth2", ""],
    ["https://api.pabom.app/x", ""],
    ["https://dev.api.pabom.app/x", ""],
    ["https://pabom.app/auth/callback/kakao?code=1", ""],
    ["android-app://com.kakao.talk/", ""],
    ["", ""],
    ["이상한 값", ""],
  ])("%s → '%s'", (from, to) => expect(cleanReferrer(from, "pabom.app")).toBe(to));
});

describe("expiredGaCookies", () => {
  it("GA 쿠키만, 상위 도메인까지 지운다", () => {
    expect(
      expiredGaCookies("_ga=1; _ga_9SNSN3FQ79=2; refresh=3; _gallery=4", "dev.pabom.app"),
    ).toEqual([
      "_ga=; Max-Age=0; Path=/",
      "_ga=; Max-Age=0; Path=/; Domain=dev.pabom.app",
      "_ga=; Max-Age=0; Path=/; Domain=pabom.app",
      "_ga_9SNSN3FQ79=; Max-Age=0; Path=/",
      "_ga_9SNSN3FQ79=; Max-Age=0; Path=/; Domain=dev.pabom.app",
      "_ga_9SNSN3FQ79=; Max-Age=0; Path=/; Domain=pabom.app",
    ]);
  });

  it("도메인이 한 칸이면 Domain 없이 지운다", () => {
    expect(expiredGaCookies("_ga=1", "localhost")).toEqual(["_ga=; Max-Age=0; Path=/"]);
  });

  it("GA 쿠키가 없으면 지울 것도 없다", () => {
    expect(expiredGaCookies("", "pabom.app")).toEqual([]);
  });
});

it("dataLayer 에는 배열이 아니라 arguments 를 넣는다", () => {
  browserGtag("event", "x");
  const last = window.dataLayer!.at(-1);
  expect(Object.prototype.toString.call(last)).toBe("[object Arguments]");
  expect(Array.from(last as ArrayLike<unknown>)).toEqual(["event", "x"]);
});
