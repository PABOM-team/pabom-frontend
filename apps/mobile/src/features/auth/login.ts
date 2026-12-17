import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { loginAttempt } from "@pabom/core/analytics/login-attempt";
import { authApi } from "@pabom/core/api/endpoints";
import { getErrorMessage } from "@pabom/core/api/errors";
import { getQueryClient } from "@pabom/core/api/query-client";
import { applyLoginResult } from "@pabom/core/api/session";
import { appLoginRedirectUri, type AuthProvider } from "@pabom/core/domain/user";
import { toast } from "@/shared/ui/toast";
import { LoginCancelled, socialToken } from "./social";

/** 로그인 뒤 돌아갈 곳. 앱 안 경로만 허용한다 */
export function safeNext(next: string | string[] | null | undefined) {
  const value = Array.isArray(next) ? next[0] : next;
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  return value;
}

/** 카카오·구글에 다녀오는 동안 로그인 뒤 돌아갈 곳. 앱은 메모리에만 둔다 (화면 새로고침이 없다) */
let loginNext: string | null = null;
export const rememberLoginNext = (next: string | null | undefined) => {
  loginNext = next ?? null;
};
export function takeLoginNext() {
  const next = loginNext;
  loginNext = null;
  return safeNext(next);
}

/** app.json·app.config.ts 의 스킴 (운영 앱 pabom, 개발 앱 pabom-dev) */
const appScheme = [Constants.expoConfig?.scheme].flat()[0] ?? "pabom";

/** 카카오·구글이 백엔드 app-callback 을 거쳐 돌려보낼 앱 주소 (pabom://auth/callback/{provider}) */
export const loginRedirectUrl = (provider: AuthProvider) =>
  appLoginRedirectUri(appScheme, provider);

export type LoginCallbackParams = {
  code?: string | null;
  state?: string | null;
  error?: string | null;
  message?: string | null;
};

/** 돌아온 주소의 쿼리를 읽는다 */
export function parseLoginCallback(url: string): LoginCallbackParams {
  const { queryParams } = Linking.parse(url);
  const pick = (key: string) => {
    const v = queryParams?.[key];
    return typeof v === "string" ? v : null;
  };
  return {
    code: pick("code"),
    state: pick("state"),
    error: pick("error"),
    message: pick("message"),
  };
}

const FAILED = "로그인하지 못했어요. 다시 시도해 주세요.";

/**
 * 로그인 결과로 새 회원(가입 토큰 또는 약관 동의 전 PENDING_TERMS)은 약관 동의, 기존 회원은 홈(또는 보던 화면)으로.
 * 탈퇴 뒤 같은 소셜 계정으로 다시 가입할 때 이전 계정의 내 정보·목록이 남아 있지 않게 먼저 비운다
 */
function finishLogin(provider: AuthProvider, login: Awaited<ReturnType<typeof authApi.callback>>) {
  const next = takeLoginNext();
  getQueryClient().clear();
  const destination = applyLoginResult(login, provider);
  loginAttempt.success(provider, destination === "agreements" ? "needs_agreement" : "member");
  if (destination === "agreements") {
    router.replace(next ? { pathname: "/agreements", params: { next } } : "/agreements");
  } else {
    router.replace((next as "/home") ?? "/home");
  }
}

/**
 * SCR-A02 브라우저 로그인 처리 (그 서비스의 SDK 키가 없는 빌드). 인가 코드로 백엔드 콜백 API(GET /auth/{provider}/callback?code&state)를 불러
 * 새 회원이면 가입 토큰, 기존 회원이면 access 토큰(refresh 는 쿠키)을 받는다.
 * state 쿠키는 로그인 주소를 받을 때 RN 네트워크 쿠키 저장소에 남아 있어 이 요청에 같이 실린다.
 * 취소하면 첫 화면으로 그냥 돌아가고, 실패하면 오류 토스트(C3-4)와 함께 첫 화면으로
 */
export async function completeLogin(provider: AuthProvider, params: LoginCallbackParams) {
  const held = loginAttempt.hold();
  if (params.error || !params.code) {
    // 동의 화면에서 취소(access_denied)는 조용히, 백엔드 오류는 문구를 보여 주고 첫 화면으로
    const failed = Boolean(params.error) && params.error !== "access_denied";
    loginAttempt.fail(provider, failed ? "error" : "cancelled", held);
    if (failed) toast(params.message ?? FAILED);
    router.replace("/welcome");
    return;
  }
  if (!params.state) {
    // 인가 코드는 있는데 state가 없으면 백엔드가 CSRF 검사를 못 하니 부르지 않는다
    loginAttempt.fail(provider, "no_state", held);
    toast(FAILED);
    router.replace("/welcome");
    return;
  }
  try {
    finishLogin(
      provider,
      await authApi.callback(provider, { code: params.code, state: params.state }),
    );
  } catch (error) {
    loginAttempt.fail(provider, "error", held);
    console.error("[auth] 로그인 콜백 실패", error);
    toast(getErrorMessage(error, FAILED));
    router.replace("/welcome");
  }
}

/**
 * SCR-A02 앱 SDK 로그인. 카카오·구글 SDK로 기기에서 토큰을 받아 백엔드(POST /auth/{provider}/token)가 검증한다.
 * 카카오톡이 깔려 있으면 카카오톡에서 동의 한 번으로 끝난다. 취소하면 첫 화면에 그대로 머문다
 */
export async function loginWithSdk(provider: AuthProvider) {
  const held = loginAttempt.hold();
  try {
    finishLogin(provider, await authApi.tokenLogin(provider, await socialToken(provider)));
  } catch (error) {
    const cancelled = error instanceof LoginCancelled;
    loginAttempt.fail(provider, cancelled ? "cancelled" : "error", held);
    if (cancelled) return;
    console.error("[auth] SDK 로그인 실패", error);
    toast(getErrorMessage(error, FAILED));
  }
}
