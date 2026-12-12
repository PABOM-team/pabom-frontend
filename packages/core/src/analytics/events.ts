import type { SkipReasonCode } from "../domain/backend";
import type { SpeciesId } from "../domain/species";
import type { AuthProvider } from "../domain/user";

/**
 * GA4 로 보내는 이벤트와 속성의 유일한 원본.
 * 이름을 바꾸면 지난 데이터와 이어지지 않으니 새 이름을 더한다.
 * 개체 이름·ID, 닉네임, 메모, 체중 값, 사진, 오류 문구, 토큰은 절대 넣지 않는다
 */
export const EVENTS = {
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
  // 할 일 완료 창. 체크형은 창 없이 바로 완료되어 start·exit 가 없다
  task_complete_start: ["care_item", "source", "overdue"],
  task_complete: ["care_item", "source", "overdue", "input", "has_memo", "duration_sec"],
  task_complete_exit: ["care_item", "source", "dirty"],
  task_undo: ["care_item", "undo_from"],
  task_skip: ["care_item", "has_reason", "skip_reason"],
  task_postpone: ["care_item", "postpone_days", "via"],
  task_skip_cancel: ["care_item", "source"],
  task_delete: ["care_item", "source"],
  task_basis_view: ["care_item", "source"],
  // 저장·삭제·변경 실패. 화면마다 이벤트를 만들지 않고 target·action 으로 나눈다
  save_fail: ["target", "action", "care_item", "reason"],
  // 기록 추가 창. 여는 곳(entry)마다 나눠 본다
  record_start: ["entry", "preset_pet"],
  record_step: ["step_name", "entry"],
  record_add: ["care_item", "pet_count", "has_memo", "has_photo", "backdated", "duration_sec"],
  record_exit: ["step_name", "dirty", "entry"],
  record_add_undo: ["care_item", "pet_count"],
  record_edit: ["care_item"],
  record_delete: ["care_item"],
  record_restore: ["care_item"],
  photo_add: ["purpose", "photo_source", "result", "reason"],
  // 문제: 화면 데이터를 못 불러옴, 오프라인·세션 만료·없는 주소·오류 화면
  load_fail: ["screen", "reason"],
  app_problem: ["kind"],
  // 홈 둘러보기
  home_date_move: ["to", "via"],
  home_pet_filter: ["filter"],
  // 체크 리스트 · 개체
  checklist_start: ["routine_count"],
  routine_toggle: ["care_item", "enabled"],
  routine_edit: ["care_item", "field", "interval_days"],
  routine_reset: ["care_item"],
  pet_stage_set: ["via"],
  pet_edit: ["stage_changed"],
  pet_delete: [],
  guideline_open: ["entry"],
  // 인계 카드. 카드 코드·링크는 보내지 않는다
  handover_start: [],
  handover_step: ["step_name"],
  handover_create: ["record_days", "photo_count", "has_routines", "has_nickname"],
  handover_exit: ["step_name"],
  handover_share: ["via"],
  handover_view: ["card_status"],
  handover_accept: ["import_routines"],
  handover_revoke: [],
  // 알림은 앱만 보낸다. 웹 푸시는 아직 쓰는 화면이 없다
  push_permission_result: ["result", "entry"],
  push_open: ["screen"],
  reminder_toggle: ["enabled", "result"],
  reminder_time: ["reminder_time"],
  push_settings_open: ["entry"],
  // 계정. 탈퇴는 기기 식별값을 새로 만들기 전에 보낸다
  logout: [],
  withdraw: ["days_since_signup", "pet_count"],
} as const satisfies Record<string, readonly string[]>;

export type EventName = keyof typeof EVENTS;

export type YesNo = "yes" | "no";
/** 기록 추가 창 단계: 누구 → 무엇 → 값 */
export type RecordStep = "who" | "what" | "value";
/** 인계 카드 만들기 단계: 고르기 → 미리보기 */
export type HandoverStep = "scope" | "preview";
/** 저장소가 막힌 브라우저에서는 가입할 때 로그인 방식을 모를 수 있다 */
export type LoginMethod = AuthProvider | "unknown";

/** 속성 값. 참·거짓은 웹과 앱의 표현이 달라 yes/no 로 보낸다 */
type ParamValues = {
  method: LoginMethod;
  result: "needs_agreement" | "member" | "granted" | "denied" | "ok" | "fail";
  reason: string;
  entry:
    | "onboarding"
    | "in_app"
    | "register"
    | "settings"
    | "home_add"
    | "past_day"
    | "weight_suggest"
    | "basis"
    | "pet_detail"
    | "routines"
    | "banner"
    | "photo"
    | "handover";
  step_name: "group" | "species" | "basic" | RecordStep | HandoverStep;
  species: SpeciesId;
  stage_known: YesNo;
  has_photo: YesNo;
  has_weight: YesNo;
  dirty: YesNo;
  care_item: string;
  source: "home" | "pet_detail";
  overdue: YesNo;
  undo_from: "toast" | "menu";
  has_reason: YesNo;
  pet_count: number;
  input: "check" | "sheet";
  has_memo: YesNo;
  /** 창을 연 때부터 저장 성공까지 초 (0~1800) */
  duration_sec: number;
  skip_reason: SkipReasonCode | "none";
  postpone_days: number;
  via:
    | "chip"
    | "calendar"
    | "strip"
    | "swipe"
    | "today_button"
    | "weight_toast"
    | "detail_card"
    | "edit"
    | "share"
    | "copy"
    | "qr"
    | "image";
  routine_count: number;
  enabled: YesNo;
  field: "interval" | "food";
  interval_days: number;
  stage_changed: YesNo;
  /** 관리 알림 시각 HH:MM (30분 단위) */
  reminder_time: string;
  days_since_signup: number;
  /** 넘긴 최근 기록 범위(일) */
  record_days: number;
  /** 대표 사진 말고 사진첩에서 고른 사진 수 */
  photo_count: number;
  has_routines: YesNo;
  has_nickname: YesNo;
  card_status: "active" | "accepted" | "expired" | "revoked" | "not_found";
  import_routines: YesNo;
  /** 화면 이름(screens.ts). 창은 *_sheet */
  screen: string;
  kind: "offline" | "session_expired" | "not_found" | "error_screen";
  to: "past" | "today" | "future";
  filter: "all" | "pet";
  preset_pet: YesNo;
  backdated: YesNo;
  purpose: "record" | "pet";
  photo_source: "camera" | "library";
  target: "task" | "record" | "pet" | "routine" | "reminder" | "account" | "handover";
  action:
    | "complete"
    | "skip"
    | "postpone"
    | "undo"
    | "skip_cancel"
    | "delete"
    | "add"
    | "edit"
    | "restore"
    | "toggle"
    | "interval"
    | "reset"
    | "time"
    | "stage"
    | "withdraw"
    | "create"
    | "accept"
    | "revoke";
};

type ParamOf<E extends EventName> = (typeof EVENTS)[E][number];

/** 늘 있지는 않은 속성. 값이 없으면 보내지 않는다 (예: 창 없이 완료하면 걸린 시간이 없다) */
export const OPTIONAL_PARAMS = {
  task_complete: ["duration_sec"],
  save_fail: ["care_item"],
  record_add: ["duration_sec"],
  photo_add: ["reason"],
  routine_edit: ["interval_days"],
  withdraw: ["days_since_signup", "pet_count"],
} as const satisfies { readonly [E in EventName]?: readonly ParamOf<E>[] };

type OptionalOf<E extends EventName> = E extends keyof typeof OPTIONAL_PARAMS
  ? (typeof OPTIONAL_PARAMS)[E][number]
  : never;

export type EventParams<E extends EventName> = Omit<Pick<ParamValues, ParamOf<E>>, OptionalOf<E>> &
  Partial<Pick<ParamValues, OptionalOf<E> & ParamOf<E>>>;

/** 사람에 붙는 값. 이탈한 사람과 남은 사람을 나눠 보는 데 쓴다 */
export const USER_PROPERTIES = {
  pet_count_band: ["0", "1", "2-3", "4+"],
  reminder_on: ["yes", "no"],
  push_allowed: ["granted", "denied", "undetermined"],
} as const;

export type UserProperty = keyof typeof USER_PROPERTIES;
export type UserPropertyValue<P extends UserProperty> = (typeof USER_PROPERTIES)[P][number];
