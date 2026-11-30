"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { LoginLoading, takeLoginNext } from "@/features/auth";
import { loginAttempt } from "@pabom/core/analytics/login-attempt";
import { authApi } from "@pabom/core/api/endpoints";
import { getErrorMessage } from "@pabom/core/api/errors";
import { applyLoginResult } from "@pabom/core/api/session";
import {
  authProviderSchema,
  type AuthProvider,
  type OAuthLoginResult,
} from "@pabom/core/domain/user";
import { toast } from "@/shared/ui/toast";

/** 인가 코드 없이 돌아온 경우 (동의 화면에서 취소 등) */
class LoginCanceled extends Error {}
/** 인가 코드는 있는데 state가 없는 경우. 백엔드가 CSRF 검사를 못 하니 부르지 않는다 */
class MissingState extends Error {}

const failReasonOf = (error: unknown) =>
  error instanceof LoginCanceled
    ? "cancelled"
    : error instanceof MissingState
      ? "no_state"
      : "error";

/**
 * 카카오·구글이 백엔드 Redirect URI(이 웹의 /api/v1/auth/{provider}/callback)로 돌려보내면
 * 그 경로가 code·state를 붙여 이 화면으로 보낸다.
 * 이 화면이 백엔드 콜백 API(GET /auth/{provider}/callback?code&state)를 credentials: include로 불러
 * 새 회원이면 가입 토큰, 기존 회원이면 access 토큰과 refresh 쿠키를 받는다.
 * state 쿠키는 로그인 주소를 받을 때 백엔드 주소에 저장돼 있어서 이 요청에 같이 실린다
 */
async function resolveLogin(
  provider: AuthProvider,
  code: string | null,
  state: string | null,
): Promise<OAuthLoginResult> {
  if (!code) throw new LoginCanceled();
  if (!state) throw new MissingState();
  return authApi.callback(provider, { code, state });
}

/**
 * SCR-A02 로그인 처리 중. Figma에는 이 화면의 실패 화면이 없어서
 * 취소하면 첫 화면으로 그냥 돌아가고, 실패하면 오류 토스트(C3-4)와 함께 첫 화면으로 간다.
 * 처리 뒤 뒤로 가기로 이 화면에 다시 오지 않게 replace로 이동
 */
export function LoginCallback() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useParams<{ provider: string }>();
  const search = useSearchParams();
  const provider = authProviderSchema.safeParse(params.provider);
  const code = search.get("code");
  const state = search.get("state");
  const errorCode = search.get("error");
  const errorMessage = search.get("message");
  const started = useRef(false);

  const login = useMutation({
    mutationFn: () => resolveLogin(provider.data!, code, state),
    onSuccess: (login) => {
      const next = takeLoginNext();
      // 이전 계정(탈퇴·로그아웃한 계정)의 내 정보·목록이 남아 있지 않게 비운다
      queryClient.clear();
      // 가입 토큰이 왔거나 약관 동의 전 회원이면 약관 동의로 (탈퇴 뒤 같은 계정으로 다시 가입할 때도)
      const destination = applyLoginResult(login, provider.data!);
      loginAttempt.success(
        provider.data!,
        destination === "agreements" ? "needs_agreement" : "member",
      );
      if (destination === "agreements") {
        router.replace(next ? `/agreements?next=${encodeURIComponent(next)}` : "/agreements");
      } else {
        router.replace(next ?? "/home");
      }
    },
    onError: (error) => {
      loginAttempt.fail(provider.data!, failReasonOf(error));
      if (!(error instanceof LoginCanceled)) {
        // 응답 모양이 스키마와 다르면 화면에는 일반 문구만 나오니, 원인은 콘솔에 남긴다
        console.error("[auth] 로그인 콜백 실패", error);
        toast(getErrorMessage(error, FAILED));
      }
      router.replace("/welcome");
    },
  });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!provider.success || errorCode) {
      // 동의 화면에서 취소(access_denied)는 조용히, 백엔드 오류는 문구를 보여 주고 첫 화면으로
      if (provider.success) {
        const canceled = errorCode === "access_denied";
        loginAttempt.fail(provider.data, canceled ? "cancelled" : "error");
        if (!canceled) toast(errorMessage ?? FAILED);
      }
      router.replace("/welcome");
      return;
    }
    login.mutate();
  }, [provider.success, provider.data, errorCode, errorMessage, login, router]);

  return <LoginLoading />;
}

const FAILED = "로그인하지 못했어요. 다시 시도해 주세요.";
