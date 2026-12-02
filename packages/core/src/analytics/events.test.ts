import { expect, it } from "vitest";
import { EVENTS, OPTIONAL_PARAMS, USER_PROPERTIES } from "./events";

/** GA·Firebase 가 스스로 쓰는 이름. 같은 이름으로 보내면 버려지거나 앱에서 예외가 난다 */
const RESERVED = [
  "ad_activeview",
  "app_clear_data",
  "app_exception",
  "app_remove",
  "app_update",
  "error",
  "first_open",
  "first_visit",
  "in_app_purchase",
  "notification_dismiss",
  "notification_foreground",
  "notification_open",
  "notification_receive",
  "os_update",
  "session_start",
  "user_engagement",
];

it("GA 한도와 예약어를 지킨다", () => {
  Object.entries(EVENTS).forEach(([name, params]) => {
    expect(name).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
    expect(name).not.toMatch(/^(firebase_|google_|ga_)/);
    expect(RESERVED).not.toContain(name);
    // 속성 한도 25개에서 app_env 자리를 뺀 수
    expect(params.length).toBeLessThanOrEqual(24);
    params.forEach((param) => expect(param).toMatch(/^[a-z][a-z0-9_]{0,39}$/));
  });
});

it("설계의 이벤트 18개가 정해진 속성으로 있다", () => {
  expect(EVENTS).toEqual({
    welcome_view: [],
    login_start: ["method"],
    login: ["method", "result"],
    login_fail: ["method", "reason"],
    sign_up: ["method"],
    pet_register_start: ["entry"],
    pet_register_step: ["step_name", "entry"],
    pet_register_complete: ["entry", "species", "stage_known", "has_photo", "has_weight"],
    pet_register_later: [],
    pet_register_exit: ["step_name", "dirty"],
    pet_register_fail: ["reason"],
    task_complete: ["care_item", "source", "overdue"],
    task_undo: ["care_item", "undo_from"],
    task_skip: ["care_item", "has_reason"],
    task_postpone: ["care_item"],
    record_add: ["care_item", "pet_count"],
    push_permission_result: ["result", "entry"],
    push_open: [],
  });
});

it("선택 속성은 그 이벤트의 속성이다", () => {
  Object.entries(OPTIONAL_PARAMS).forEach(([name, optional]) => {
    const params: readonly string[] = EVENTS[name as keyof typeof EVENTS];
    (optional as readonly string[]).forEach((param) => expect(params).toContain(param));
  });
});

it("사용자 속성 이름이 GA 규칙을 지킨다", () => {
  Object.keys(USER_PROPERTIES).forEach((name) => {
    expect(name).toMatch(/^[a-z][a-z0-9_]{0,23}$/);
    expect(name).not.toMatch(/^(firebase_|google_|ga_)/);
  });
});
