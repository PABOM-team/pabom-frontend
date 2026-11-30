import { afterEach, beforeEach, expect, it, vi } from "vitest";

type Sent = [name: string, params: Record<string, string | number>];

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

let log: Sent[] = [];
const withoutEnv = (params: Sent[1]) =>
  Object.fromEntries(Object.entries(params).filter(([key]) => key !== "app_env"));
const sent = () => log.map(([name, params]) => [name, withoutEnv(params)]);
const names = () => log.map(([name]) => name);

/** 새로 연 페이지처럼 모듈을 처음부터 불러온다 */
async function openPage() {
  vi.resetModules();
  const { configureAnalytics } = await import("./analytics");
  configureAnalytics({
    event: (name, params) => void log.push([name, params]),
    screen: () => undefined,
    reset: () => undefined,
  });
  return (await import("./login-attempt")).loginAttempt;
}

beforeEach(() => {
  log = [];
  vi.stubGlobal("sessionStorage", memoryStorage());
});
afterEach(() => vi.unstubAllGlobals());

it("시작하고 성공하면 login 하나", async () => {
  const loginAttempt = await openPage();
  loginAttempt.start("kakao");
  loginAttempt.success("kakao", "member");
  expect(sent()).toEqual([
    ["login_start", { method: "kakao" }],
    ["login", { method: "kakao", result: "member" }],
  ]);
});

it("결과가 두 번 오면 처음 것만 남는다", async () => {
  const loginAttempt = await openPage();
  loginAttempt.start("google");
  loginAttempt.success("google", "member");
  loginAttempt.success("google", "member");
  loginAttempt.fail("google", "error");
  loginAttempt.abandon();
  expect(names()).toEqual(["login_start", "login"]);
});

it("실패 뒤에 온 성공은 보내지 않는다", async () => {
  const loginAttempt = await openPage();
  loginAttempt.start("kakao");
  loginAttempt.fail("kakao", "error");
  loginAttempt.success("kakao", "member");
  expect(sent()).toEqual([
    ["login_start", { method: "kakao" }],
    ["login_fail", { method: "kakao", reason: "error" }],
  ]);
});

it("열린 시도를 버리면 cancelled 하나", async () => {
  const loginAttempt = await openPage();
  loginAttempt.start("kakao");
  loginAttempt.abandon();
  loginAttempt.abandon();
  expect(sent()).toEqual([
    ["login_start", { method: "kakao" }],
    ["login_fail", { method: "kakao", reason: "cancelled" }],
  ]);
});

it("시도 없이 온 실패와 버리기는 보내지 않고, 성공은 보낸다", async () => {
  const loginAttempt = await openPage();
  loginAttempt.fail("kakao", "error");
  loginAttempt.abandon();
  loginAttempt.success("kakao", "needs_agreement");
  expect(sent()).toEqual([["login", { method: "kakao", result: "needs_agreement" }]]);
});

it("시도 없이 온 성공도 두 번째는 보내지 않는다", async () => {
  const loginAttempt = await openPage();
  loginAttempt.success("kakao", "member");
  loginAttempt.success("kakao", "member");
  expect(names()).toEqual(["login"]);
});

it("다시 시작하면 새 시도다", async () => {
  const loginAttempt = await openPage();
  loginAttempt.start("kakao");
  loginAttempt.fail("kakao", "cancelled");
  loginAttempt.start("google");
  loginAttempt.success("google", "member");
  expect(names()).toEqual(["login_start", "login_fail", "login_start", "login"]);
});

it("페이지를 옮겨도 열린 시도가 이어진다", async () => {
  (await openPage()).start("kakao");
  (await openPage()).abandon();
  expect(sent().at(-1)).toEqual(["login_fail", { method: "kakao", reason: "cancelled" }]);
});

it("페이지를 옮겨도 닫힌 시도는 닫혀 있다", async () => {
  const first = await openPage();
  first.start("kakao");
  first.success("kakao", "member");
  (await openPage()).abandon();
  expect(names()).toEqual(["login_start", "login"]);
});

it("뒤로 가서 되살아난 첫 화면이 이미 끝난 로그인을 취소로 세지 않는다", async () => {
  const welcome = await openPage();
  welcome.start("kakao");
  const callback = await openPage();
  callback.success("kakao", "member");
  // 브라우저가 첫 화면 문서를 메모리째 되살린다 (bfcache)
  welcome.abandon();
  expect(names()).toEqual(["login_start", "login"]);
});

it("다른 문서에서 새로 시작한 로그인도 이어받는다", async () => {
  const first = await openPage();
  first.start("kakao");
  first.abandon();
  (await openPage()).start("google");
  first.abandon();
  expect(sent().at(-1)).toEqual(["login_fail", { method: "google", reason: "cancelled" }]);
});

it("읽기는 되고 쓰기만 막히면 낡은 저장 값 대신 메모리를 쓴다", async () => {
  const stale = JSON.stringify({ method: "kakao", open: false });
  vi.stubGlobal("sessionStorage", {
    getItem: () => stale,
    setItem: () => {
      throw new Error("quota");
    },
  });
  const loginAttempt = await openPage();
  loginAttempt.start("google");
  loginAttempt.success("google", "member");
  expect(names()).toEqual(["login_start", "login"]);
});

it("저장된 값이 깨져 있으면 시도가 없는 것으로 본다", async () => {
  sessionStorage.setItem("pabom-login-attempt", "{이상한 값");
  (await openPage()).abandon();
  expect(names()).toEqual([]);
});

it("sessionStorage 가 막혀 있어도 메모리로 이어진다", async () => {
  const blocked = () => {
    throw new Error("denied");
  };
  vi.stubGlobal("sessionStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
  const loginAttempt = await openPage();
  loginAttempt.start("kakao");
  loginAttempt.success("kakao", "member");
  expect(names()).toEqual(["login_start", "login"]);
});

it("sessionStorage 가 없는 앱에서도 메모리로 이어진다", async () => {
  vi.stubGlobal("sessionStorage", undefined);
  const loginAttempt = await openPage();
  loginAttempt.start("google");
  loginAttempt.abandon();
  expect(names()).toEqual(["login_start", "login_fail"]);
});
