import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EVENTS, type EventName } from "./events";

/** 이벤트를 심은 앱 */
const APPS = ["web", "mobile"] as const;

/** 화면 코드에 있어야 하는 글자. 웹·앱에 같은 호출을 두 번 쓰므로 빠뜨린 것을 여기서 잡는다 */
const CALLS: Record<EventName, { call: string; mobileOnly?: true }> = {
  welcome_view: { call: 'track("welcome_view"' },
  login_start: { call: "loginAttempt.start(" },
  login: { call: "loginAttempt.success(" },
  login_fail: { call: "loginAttempt.fail(" },
  sign_up: { call: 'track("sign_up"' },
  pet_register_start: { call: "tracker.mount(" },
  pet_register_step: { call: "tracker.step(" },
  pet_register_complete: { call: "tracker.complete(" },
  pet_register_later: { call: "tracker.later(" },
  pet_register_exit: { call: "tracker.unmount(" },
  pet_register_fail: { call: "tracker.fail(" },
  task_complete_start: { call: "completeAttempt.open(" },
  task_complete: { call: 'track("task_complete"' },
  task_complete_exit: { call: "completeAttempt.close(" },
  task_skip_cancel: { call: 'track("task_skip_cancel"' },
  task_delete: { call: 'track("task_delete"' },
  task_basis_view: { call: 'track("task_basis_view"' },
  save_fail: { call: 'track("save_fail"' },
  task_undo: { call: 'track("task_undo"' },
  task_skip: { call: 'track("task_skip"' },
  task_postpone: { call: 'track("task_postpone"' },
  record_start: { call: "recordAttempt.open(" },
  record_step: { call: "recordAttempt.step(" },
  record_add: { call: 'track("record_add"' },
  record_exit: { call: "recordAttempt.close(" },
  record_add_undo: { call: 'track("record_add_undo"' },
  record_edit: { call: 'track("record_edit"' },
  record_delete: { call: 'track("record_delete"' },
  record_restore: { call: 'track("record_restore"' },
  photo_add: { call: 'track("photo_add"' },
  load_fail: { call: 'track("load_fail"' },
  app_problem: { call: 'track("app_problem"' },
  home_date_move: { call: 'track("home_date_move"' },
  home_pet_filter: { call: 'track("home_pet_filter"' },
  checklist_start: { call: 'track("checklist_start"' },
  routine_toggle: { call: 'track("routine_toggle"' },
  routine_edit: { call: 'track("routine_edit"' },
  routine_reset: { call: 'track("routine_reset"' },
  pet_stage_set: { call: 'track("pet_stage_set"' },
  pet_edit: { call: 'track("pet_edit"' },
  pet_delete: { call: 'track("pet_delete"' },
  guideline_open: { call: 'track("guideline_open"' },
  handover_start: { call: "handoverTracker.mount(" },
  handover_step: { call: "handoverTracker.step(" },
  handover_create: { call: "handoverTracker.complete(" },
  handover_exit: { call: "handoverTracker.unmount(" },
  handover_share: { call: 'track("handover_share"' },
  handover_view: { call: 'track("handover_view"' },
  handover_accept: { call: 'track("handover_accept"' },
  handover_revoke: { call: 'track("handover_revoke"' },
  push_permission_result: { call: "trackPushPermission(next", mobileOnly: true },
  push_open: { call: "trackPushOpen(notification.", mobileOnly: true },
  reminder_toggle: { call: 'track("reminder_toggle"', mobileOnly: true },
  reminder_time: { call: 'track("reminder_time"', mobileOnly: true },
  push_settings_open: { call: 'track("push_settings_open"', mobileOnly: true },
  logout: { call: 'track("logout"' },
  withdraw: { call: 'track("withdraw"' },
};

const root = join(import.meta.dirname, "../../../../apps");

const sourceOf = (app: string) =>
  readdirSync(join(root, app, "src"), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => readFileSync(join(root, app, "src", file), "utf8"))
    .join("\n");

it("모든 이벤트에 호출 자리가 정해져 있다", () => {
  expect(new Set(Object.keys(CALLS))).toEqual(new Set(Object.keys(EVENTS)));
});

describe.each(APPS)("%s", (app) => {
  const source = sourceOf(app);
  it.each(Object.entries(CALLS).filter(([, { mobileOnly }]) => app === "mobile" || !mobileOnly))(
    "%s 를 보낸다",
    (_, { call }) => expect(source.includes(call), call).toBe(true),
  );
});

/** 이벤트 이름이 없어 위에서 못 잡지만, 빠지면 숫자가 틀리거나 꺼짐이 깨지는 연결 */
const WIRING: Record<(typeof APPS)[number], readonly string[]> = {
  web: [
    'setUserProperty("pet_count_band"',
    "loginAttempt.abandon(",
    "trackScreen(pathname)",
    "resetAnalytics()",
    "<Analytics />",
  ],
  mobile: [
    'setUserProperty("pet_count_band"',
    'setUserProperty("reminder_on"',
    'setUserProperty("push_allowed"',
    "loginAttempt.abandon(",
    "loginAttempt.cancelSoon(provider)",
    "loginAttempt.hold()",
    "trackScreen(pathname)",
    "<ScreenTracker />",
    "resetAnalytics();",
    "enabled: env.analyticsEnabled && Constants.expoConfig?.extra?.firebaseReady === true",
    'requestPushPermission("register")',
    'requestPushPermission("settings")',
  ],
};

describe.each(APPS)("%s 연결", (app) => {
  const source = sourceOf(app);
  it.each(WIRING[app])("%s", (call) => expect(source.includes(call), call).toBe(true));
});

/** 탈퇴 화면과 로그인 기능 파일 (웹·앱 위치가 다르다) */
const ACCOUNT_FILES = {
  web: {
    withdraw: "web/src/app/(app)/settings/withdraw/withdraw-screen.tsx",
    auth: "web/src/features/auth/index.tsx",
  },
  mobile: {
    withdraw: "mobile/src/screens/settings/withdraw-screen.tsx",
    auth: "mobile/src/features/auth/index.tsx",
  },
} as const;

describe.each(APPS)("%s 계정", (app) => {
  it("탈퇴 이벤트는 기기 식별값을 새로 만들기 전에 보낸다", () => {
    const source = readFileSync(join(root, ACCOUNT_FILES[app].withdraw), "utf8");
    const sent = source.indexOf('track("withdraw"');
    expect(sent).toBeGreaterThan(-1);
    expect(sent).toBeLessThan(source.indexOf("resetAnalytics()"));
  });

  it("로그아웃은 기기 식별값을 새로 만들지 않는다", () => {
    const source = readFileSync(join(root, ACCOUNT_FILES[app].auth), "utf8");
    expect(source).toContain('track("logout"');
    expect(source).not.toContain("resetAnalytics");
  });
});
