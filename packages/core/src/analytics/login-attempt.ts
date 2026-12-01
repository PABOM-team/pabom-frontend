import { z } from "zod";
import { track } from "./analytics";
import type { EventParams, LoginMethod } from "./events";

const KEY = "pabom-login-attempt";

/** 앱의 인증 창이 닫힌 뒤 결과를 기다리는 시간 */
const CANCEL_GRACE_MS = 3000;

const attemptSchema = z.object({
  method: z.enum(["kakao", "google", "unknown"]),
  state: z.enum(["open", "failed", "done"]),
});
type Attempt = z.infer<typeof attemptSchema>;

/** 저장소를 못 쓰는 곳(앱, 사생활 보호 모드)에서 쓰는 값 */
let memory: Attempt | null = null;
/** 마지막 쓰기가 막혔는지. 그때 저장소에 남은 값은 낡은 것이다 */
let writeBlocked = false;
/** 앱에서 인증 창이 닫혀 취소를 기다리는 중 */
let pendingCancel: ReturnType<typeof setTimeout> | undefined;
/** 로그인 결과를 백엔드에 확인하는 중 */
let settling = false;

/**
 * 웹은 카카오·구글에 다녀오는 동안 페이지가 바뀌어 sessionStorage 로 잇는다.
 * 뒤로 가서 되살아난 첫 화면은 메모리가 떠날 때 그대로라, 그사이 콜백 화면이 닫은 시도를 모른다. 저장소를 먼저 믿는다
 */
function read(): Attempt | null {
  if (!globalThis.sessionStorage || writeBlocked) return memory;
  try {
    const raw = globalThis.sessionStorage.getItem(KEY);
    // 예전 버전이 남긴 다른 모양이면 시도가 없는 것으로 본다
    return raw ? (attemptSchema.safeParse(JSON.parse(raw)).data ?? null) : null;
  } catch {
    return memory;
  }
}

function write(attempt: Attempt) {
  memory = attempt;
  try {
    globalThis.sessionStorage?.setItem(KEY, JSON.stringify(attempt));
    writeBlocked = false;
  } catch {
    // 저장소를 못 쓰면 메모리 값만으로 이어 간다
    writeBlocked = true;
  }
}

function settle() {
  clearTimeout(pendingCancel);
  settling = false;
}

/**
 * 로그인 시도의 결과를 남긴다. 실패·취소는 한 시도에 하나, 성공도 하나다.
 * 취소로 센 뒤에 온 성공은 실제로 로그인된 것이라 남기고, 성공 뒤의 실패는 버린다
 */
export const loginAttempt = {
  start(method: LoginMethod) {
    settle();
    write({ method, state: "open" });
    track("login_start", { method });
  },
  /** 앱이 콜백 주소로 바로 켜지면 시작을 못 봤을 수 있어, 이미 성공한 시도가 아니면 보낸다 */
  success(
    method: LoginMethod,
    result: Extract<EventParams<"login">["result"], "needs_agreement" | "member">,
  ) {
    settle();
    if (read()?.state === "done") return;
    write({ method, state: "done" });
    track("login", { method, result });
  },
  fail(method: LoginMethod, reason: "cancelled" | "no_state" | "error") {
    settle();
    if (read()?.state !== "open") return;
    write({ method, state: "failed" });
    track("login_fail", { method, reason });
  },
  /** 열린 시도를 두고 첫 화면이 다시 보였다. 사용자가 그만둔 것이다 */
  abandon() {
    const attempt = read();
    if (attempt?.state === "open") this.fail(attempt.method, "cancelled");
  },
  /**
   * 앱의 인증 창이 결과 없이 닫혔다. Android 는 로그인에 성공해도 앱이 앞으로 오는 순간 닫혔다고 먼저 알릴 수 있어
   * 잠깐 기다렸다 센다. 이미 결과를 확인하는 중이면 취소가 아니다
   */
  cancelSoon(method: LoginMethod) {
    clearTimeout(pendingCancel);
    if (settling) return;
    pendingCancel = setTimeout(() => this.fail(method, "cancelled"), CANCEL_GRACE_MS);
  },
  /** 앱이 콜백 주소로 돌아와 결과를 확인하기 시작했다 */
  hold() {
    clearTimeout(pendingCancel);
    settling = true;
  },
};
