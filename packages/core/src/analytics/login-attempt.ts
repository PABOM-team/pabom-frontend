import { track } from "./analytics";
import type { EventParams, LoginMethod } from "./events";

const KEY = "pabom-login-attempt";

type Attempt = { method: LoginMethod; open: boolean };

/** 저장소를 못 쓰는 곳(앱, 사생활 보호 모드)에서 쓰는 값 */
let memory: Attempt | null = null;
/** 마지막 쓰기가 막혔는지. 그때 저장소에 남은 값은 낡은 것이다 */
let writeBlocked = false;

/**
 * 웹은 카카오·구글에 다녀오는 동안 페이지가 바뀌어 sessionStorage 로 잇는다.
 * 뒤로 가서 되살아난 첫 화면은 메모리가 떠날 때 그대로라, 그사이 콜백 화면이 닫은 시도를 모른다. 저장소를 먼저 믿는다
 */
function read(): Attempt | null {
  if (!globalThis.sessionStorage || writeBlocked) return memory;
  try {
    const raw = globalThis.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Attempt) : null;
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

/**
 * 로그인 시도 하나에 결과(login·login_fail) 하나만 남긴다.
 * 앱 브라우저 로그인은 버튼과 콜백 화면이 결과를 둘 다 알릴 수 있고, 웹은 카카오·구글에서 뒤로 오면 결과가 오지 않는다
 */
export const loginAttempt = {
  start(method: LoginMethod) {
    write({ method, open: true });
    track("login_start", { method });
  },
  /** 앱이 콜백 주소로 바로 켜지면 시작을 못 봤을 수 있어, 닫힌 시도가 아니면 보낸다 */
  success(
    method: LoginMethod,
    result: Extract<EventParams<"login">["result"], "needs_agreement" | "member">,
  ) {
    if (read()?.open === false) return;
    write({ method, open: false });
    track("login", { method, result });
  },
  fail(method: LoginMethod, reason: "cancelled" | "no_state" | "error") {
    if (!read()?.open) return;
    write({ method, open: false });
    track("login_fail", { method, reason });
  },
  /** 열린 시도를 두고 첫 화면이 다시 보였다. 사용자가 그만둔 것이다 */
  abandon() {
    const attempt = read();
    if (attempt?.open) this.fail(attempt.method, "cancelled");
  },
};
