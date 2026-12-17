import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as WebBrowser from "expo-web-browser";
import { Redirect, router, usePathname } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { track } from "@pabom/core/analytics/analytics";
import { loginAttempt } from "@pabom/core/analytics/login-attempt";
import { authApi } from "@pabom/core/api/endpoints";
import { getErrorMessage } from "@pabom/core/api/errors";
import { clearSession, isSignedOut } from "@pabom/core/api/session";
import type { AuthProvider } from "@pabom/core/domain/user";
import { meQueries } from "@pabom/core/entities/session";
import { unregisterPushToken } from "@/features/push";
import { Text } from "@/shared/ui/text";
import { radius, semantic } from "@/shared/ui/theme";
import { toast } from "@/shared/ui/toast";
import {
  completeLogin,
  loginRedirectUrl,
  loginWithSdk,
  parseLoginCallback,
  rememberLoginNext,
} from "./login";
import { PawLoader } from "./paw-loader";
import { isSdkReady, socialLogout } from "./social";

export { completeLogin, parseLoginCallback, safeNext, takeLoginNext } from "./login";
export { PawLoader } from "./paw-loader";
export { socialLogout } from "./social";
export { FootprintWalk, WelcomeHero } from "./welcome-hero";

// 다른 앱에서 돌아왔을 때 열려 있던 인증 창을 닫는다
WebBrowser.maybeCompleteAuthSession();

/**
 * 카카오·구글 로그인 버튼 (각 서비스 가이드 모양, Figma A01 하단 고정 영역).
 * 이 빌드에 그 서비스의 SDK 키가 있으면 SDK로 로그인한다 (카카오톡·OS 계정 선택 창, loginWithSdk).
 * 키가 없으면 브라우저 로그인: 앱 주소(redirect_uri)를 넘겨 백엔드에서 로그인 주소를 받고(state 쿠키도 함께) 앱 안 인증 브라우저로 띄운다.
 * 카카오·구글 → 백엔드 app-callback → 앱 스킴(pabom://auth/callback/{provider}?code&state)으로 돌아오면
 * 그 주소의 code·state 로 로그인을 마친다.
 * onBusyChange 로 로그인 중인지 알려 주면 첫 화면이 '로그인하고 있어요'(A02)를 덮어 보여 준다
 */
export function LoginButtons({
  next,
  labels = { kakao: "카카오로 시작하기", google: "Google 계정으로 시작하기" },
  onBusyChange,
}: {
  next?: string | null;
  labels?: Record<AuthProvider, string>;
  onBusyChange?: (busy: boolean) => void;
}) {
  const login = useMutation({
    mutationFn: async (provider: AuthProvider) => {
      if (isSdkReady(provider)) {
        await loginWithSdk(provider);
        return;
      }
      const redirectUrl = loginRedirectUrl(provider);
      const { authorizationUrl } = await authApi.appLoginUrl(provider, redirectUrl);
      const result = await WebBrowser.openAuthSessionAsync(authorizationUrl, redirectUrl);
      // 브라우저를 닫거나 뒤로 가면 아무 일도 없던 것처럼 첫 화면에 머문다
      if (result.type === "success") await completeLogin(provider, parseLoginCallback(result.url));
      // iOS 의 cancel 은 사용자가 창을 닫은 것이고, Android 의 dismiss 는 성공했을 때도 먼저 올 수 있다
      else if (result.type === "cancel") loginAttempt.fail(provider, "cancelled");
      else loginAttempt.cancelSoon(provider);
    },
    onError: (error, provider) => {
      loginAttempt.fail(provider, "error");
      toast(getErrorMessage(error, "로그인을 시작하지 못했어요."));
    },
  });

  useEffect(() => {
    onBusyChange?.(login.isPending);
  }, [login.isPending, onBusyChange]);

  const start = (provider: AuthProvider) => {
    rememberLoginNext(next);
    loginAttempt.start(provider);
    login.mutate(provider);
  };

  // 로그인 주소를 받아 인증 창이 뜨기까지 몇 초 걸릴 수 있어, 누른 버튼에 로딩을 보여 준다
  const loadingOf = (provider: AuthProvider) => login.isPending && login.variables === provider;

  return (
    <View style={{ gap: 12 }}>
      <SocialButton
        provider="kakao"
        disabled={login.isPending}
        loading={loadingOf("kakao")}
        onPress={() => start("kakao")}
      >
        {labels.kakao}
      </SocialButton>
      <SocialButton
        provider="google"
        disabled={login.isPending}
        loading={loadingOf("google")}
        onPress={() => start("google")}
      >
        {labels.google}
      </SocialButton>
    </View>
  );
}

/** 카카오(노랑 · 심볼 18) · 구글(흰 바탕 · 회색 테두리 · G 20) 버튼. 56px · 모서리 12 */
function SocialButton({
  provider,
  children,
  disabled,
  loading,
  onPress,
}: {
  provider: AuthProvider;
  children: string;
  disabled: boolean;
  loading: boolean;
  onPress: () => void;
}) {
  const kakao = provider === "kakao";
  const textColor = kakao ? semantic.kakaoForeground : semantic.foreground;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy: loading }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.social,
        kakao ? styles.kakao : styles.google,
        { gap: kakao ? 8 : 10 },
        pressed && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <>
          {kakao ? <KakaoSymbol /> : <GoogleSymbol />}
          <Text variant={kakao ? "body-xl" : "body-lg"} weight="medium" color={textColor}>
            {children}
          </Text>
        </>
      )}
    </Pressable>
  );
}

function KakaoSymbol() {
  return (
    <Svg viewBox="0 0 18 18" width={18} height={18}>
      <Path
        fill="#191919"
        d="M9 1.5C4.58 1.5 1 4.32 1 7.8c0 2.24 1.5 4.2 3.74 5.32l-.95 3.48c-.08.3.26.54.52.37l4.15-2.74c.18.01.36.02.54.02 4.42 0 8-2.82 8-6.3S13.42 1.5 9 1.5Z"
      />
    </Svg>
  );
}

function GoogleSymbol() {
  return (
    <Svg viewBox="0 0 18 18" width={20} height={20}>
      <Path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
      />
      <Path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <Path
        fill="#FBBC05"
        d="M3.97 10.72A5.41 5.41 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33Z"
      />
      <Path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
      />
    </Svg>
  );
}

/**
 * 로그아웃·탈퇴 뒤 이 기기에 남은 로그인 흔적을 모두 지운다.
 * access·가입 토큰, 로그인 회원 정보, 로그인 뒤 돌아갈 곳, 불러 둔 내 정보·목록.
 * 남겨 두면 같은 소셜 계정으로 다시 가입할 때 약관 동의 대신 이전 화면(설정 등)으로 갈 수 있다
 */
export function useResetSession() {
  const queryClient = useQueryClient();
  return () => {
    clearSession();
    rememberLoginNext(null);
    // 보던 화면이 내 정보를 다시 불러 첫 화면 주소에 next를 붙이지 않도록 먼저 옮긴다
    router.replace("/welcome");
    queryClient.clear();
  };
}

export function useLogout() {
  const resetSession = useResetSession();
  return useMutation({
    // 기기 식별값은 그대로 둔다. 회원 번호 없이 같은 사람을 이어 보는 근거가 기기뿐이다
    onMutate: () => track("logout", {}),
    mutationFn: async () => {
      // 이 기기로 더 알림이 오지 않게 access 토큰이 살아 있을 때 먼저 푸시 토큰을 지운다
      await unregisterPushToken();
      // 기기의 카카오·구글 로그인도 지워 다음에 다른 계정을 고를 수 있게 한다
      await Promise.all([authApi.logout(), socialLogout()]);
    },
    onSettled: resetSession,
  });
}

/** 화면을 불러오는 동안 (Figma 파봄 로딩). label 을 주면 아래에 한 줄 안내 */
export function FullScreenLoading({ label }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <PawLoader />
      {label ? (
        <Text variant="body-xl" weight="medium" color={semantic.mutedForeground}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

/** SCR-A02 로그인 처리 중 */
export function LoginLoading() {
  return <FullScreenLoading label="로그인하고 있어요" />;
}

/**
 * 로그인이 필요한 화면을 감싼다.
 * - 로그인 안 됨 → 첫 화면(보던 주소를 기억)
 * - 약관 동의 전 → 약관 동의 (동의 전에는 다른 화면으로 못 감)
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: me, isError } = useQuery(meQueries.detail());
  const [initialPath] = useState(pathname);

  // 로그아웃·탈퇴한 직후에는 보던 화면을 기억하지 않는다 (다시 로그인하면 그 화면으로 가 버린다)
  if (isError) {
    return isSignedOut() ? (
      <Redirect href="/welcome" />
    ) : (
      <Redirect href={{ pathname: "/welcome", params: { next: initialPath } }} />
    );
  }
  if (me?.status === "PENDING_TERMS") return <Redirect href="/agreements" />;
  if (!me) return <FullScreenLoading />;
  return children;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    backgroundColor: semantic.screen,
  },
  social: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: radius.lg,
  },
  kakao: { backgroundColor: semantic.kakao },
  google: { backgroundColor: semantic.card, borderWidth: 1, borderColor: semantic.input },
  pressed: { opacity: 0.7 },
});
