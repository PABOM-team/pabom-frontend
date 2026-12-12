import { afterEach, describe, expect, it, vi } from "vitest";
import { configureAnalytics, trackScreen } from "./analytics";
import { screenOf } from "./screens";

describe("screenOf", () => {
  it.each([
    ["/welcome", "welcome", "/welcome"],
    ["/agreements", "agreements", "/agreements"],
    ["/terms", "terms", "/terms"],
    ["/home", "home", "/home"],
    ["/pets", "pets", "/pets"],
    ["/pets/new", "pet_register", "/pets/new"],
    ["/pets/12", "pet_detail", "/pets/[petId]"],
    ["/pets/12/edit", "pet_edit", "/pets/[petId]/edit"],
    ["/pets/12/records", "pet_records", "/pets/[petId]/records"],
    ["/pets/12/album", "pet_album", "/pets/[petId]/album"],
    ["/pets/12/album/feed", "pet_album_feed", "/pets/[petId]/album/feed"],
    ["/pets/12/routines", "pet_routines", "/pets/[petId]/routines"],
    ["/pets/12/handover", "handover_create", "/pets/[petId]/handover"],
    ["/h/Ab3_xY-9kLmN", "handover_preview", "/h/[code]"],
    ["/h/Ab3_xY-9kLmN/accept", "handover_accept", "/h/[code]/accept"],
    ["/settings/handover-cards", "handover_cards", "/settings/handover-cards"],
    ["/settings", "settings", "/settings"],
    ["/settings/notifications", "settings_notifications", "/settings/notifications"],
    ["/settings/guidelines", "guidelines", "/settings/guidelines"],
    ["/settings/guidelines/crested_gecko", "guideline_detail", "/settings/guidelines/[speciesId]"],
    ["/settings/withdraw", "withdraw", "/settings/withdraw"],
    ["/pets/12/", "pet_detail", "/pets/[petId]"],
  ])("%s → %s", (pathname, name, path) => {
    expect(screenOf(pathname)).toEqual({ name, path });
  });

  it.each(["/", "", "/auth/callback/kakao", "/auth/callback/google/", "/~offline"])(
    "'%s' 는 보내지 않는다",
    (pathname) => expect(screenOf(pathname)).toBeNull(),
  );

  it.each([
    "/pets/12/secret",
    "/PETS/12",
    "/share/abc123",
    "/settings/guidelines/a/b",
    "/pets/12%2Fedit/x",
    "/pets//12",
    "/xpets/new",
    "/pets/new/12",
  ])("모르는 주소 %s 는 other 다", (pathname) => {
    expect(screenOf(pathname)).toEqual({ name: "other", path: "/other" });
  });
});

describe("trackScreen", () => {
  afterEach(() => configureAnalytics(undefined));

  const start = () => {
    const screen = vi.fn();
    configureAnalytics({ event: vi.fn(), screen, reset: vi.fn(), userProperty: vi.fn() });
    return screen;
  };

  it("같은 주소가 이어서 오면 한 번만 보낸다", () => {
    const screen = start();
    ["/home", "/home", "/pets/1", "/pets/2"].forEach(trackScreen);
    expect(screen.mock.calls.map(([s]) => s?.name)).toEqual(["home", "pet_detail", "pet_detail"]);
  });

  it("이름 없는 화면은 null 로 알린다", () => {
    const screen = start();
    trackScreen("/auth/callback/kakao");
    expect(screen).toHaveBeenCalledWith(null);
  });

  it("다시 끼우면 같은 주소도 새로 보낸다", () => {
    start();
    trackScreen("/home");
    const screen = start();
    trackScreen("/home");
    expect(screen).toHaveBeenCalledOnce();
  });

  it("전송기가 없으면 예외 없이 지나간다", () => {
    expect(() => trackScreen("/home")).not.toThrow();
  });
});
