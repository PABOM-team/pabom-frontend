import type { Screen } from "./analytics";

/** 보내도 되는 경로. 여기 없는 주소는 other 가 되어 주소에 든 값이 GA 로 나가지 않는다. 앞에 있는 것이 먼저다 */
const SCREENS: readonly Screen[] = [
  { path: "/welcome", name: "welcome" },
  { path: "/agreements", name: "agreements" },
  { path: "/terms", name: "terms" },
  { path: "/home", name: "home" },
  { path: "/pets", name: "pets" },
  { path: "/pets/new", name: "pet_register" },
  { path: "/pets/[petId]", name: "pet_detail" },
  { path: "/pets/[petId]/edit", name: "pet_edit" },
  { path: "/pets/[petId]/records", name: "pet_records" },
  { path: "/pets/[petId]/album", name: "pet_album" },
  { path: "/pets/[petId]/album/feed", name: "pet_album_feed" },
  { path: "/pets/[petId]/routines", name: "pet_routines" },
  { path: "/pets/[petId]/handover", name: "handover_create" },
  // 카드 코드는 링크를 여는 열쇠라 경로 틀만 보낸다
  { path: "/h/[code]", name: "handover_preview" },
  { path: "/h/[code]/records", name: "handover_records" },
  { path: "/h/[code]/accept", name: "handover_accept" },
  { path: "/settings", name: "settings" },
  { path: "/settings/notifications", name: "settings_notifications" },
  { path: "/settings/guidelines", name: "guidelines" },
  { path: "/settings/guidelines/[speciesId]", name: "guideline_detail" },
  { path: "/settings/handover-cards", name: "handover_cards" },
  { path: "/settings/withdraw", name: "withdraw" },
];

const OTHER: Screen = { name: "other", path: "/other" };

const toPattern = (path: string) => new RegExp(`^${path.replace(/\[[^\]]+\]/g, "[^/]+")}$`);

const MATCHERS = SCREENS.map((screen) => ({ screen, pattern: toPattern(screen.path) }));

/** 바로 다른 화면으로 넘어가거나 화면이라 할 수 없는 주소 */
const isUnnamed = (path: string) =>
  path === "" || path === "/~offline" || path.startsWith("/auth/callback/");

/** 지금 주소 → 화면 이름과 경로 틀. 보내지 않을 주소면 null */
export function screenOf(pathname: string): Screen | null {
  const path = pathname.replace(/\/$/, "");
  if (isUnnamed(path)) return null;
  return MATCHERS.find(({ pattern }) => pattern.test(path))?.screen ?? OTHER;
}
