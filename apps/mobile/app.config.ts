/// <reference types="node" />
import type { ConfigContext, ExpoConfig } from "expo/config";
import { withDangerousMod, withPodfile, type ConfigPlugin } from "expo/config-plugins";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * app.json(운영 앱 "파봄")을 기본으로 두고, APP_VARIANT=development 이면 개발 서버용 별도 앱 "파봄(dev)"으로 바꾼다.
 * eas.json 의 development·preview 프로필이 APP_VARIANT 를 넣는다.
 * 번들 ID·스킴이 달라 운영 앱과 한 폰에 같이 설치되고, 로그인 콜백(…://auth/callback/{provider})도 섞이지 않는다
 */
const IS_DEV_APP = process.env.APP_VARIANT === "development";

/**
 * 카카오·구글 로그인 SDK 키. eas.json 프로필 env 나 .env.local 에서 읽는다 (모두 앱 안에 들어가는 공개 값).
 * 키가 없으면 그 SDK 플러그인을 빼서 키 없이도 빌드되고, 로그인 버튼은 브라우저 로그인으로 간다
 */
const kakaoAppKey = process.env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY;
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

type PluginEntry = [string, Record<string, unknown>];

/** 구글 iOS 클라이언트 ID(123-abc.apps.googleusercontent.com)를 뒤집은 URL 스킴 */
const reversedClientId = (clientId: string) => clientId.split(".").toReversed().join(".");

const socialLoginPlugins: PluginEntry[] = [
  ...(kakaoAppKey
    ? [["@react-native-seoul/kakao-login", { kakaoAppKey }] satisfies PluginEntry]
    : []),
  ...(googleIosClientId
    ? [
        [
          "@react-native-google-signin/google-signin",
          { iosUrlScheme: reversedClientId(googleIosClientId) },
        ] satisfies PluginEntry,
      ]
    : []),
  // 카카오 SDK 는 카카오 저장소에서 받는다
  [
    "expo-build-properties",
    {
      // RNFirebase 27 은 SPM 전용이고 SPM 은 동적 프레임워크여야 한다
      ios: { useFrameworks: "dynamic" },
      android: { extraMavenRepos: ["https://devrepo.kakao.com/nexus/content/groups/public/"] },
    },
  ],
];

/**
 * 카카오톡 로그인에서 돌아오는 주소(kakao{앱 키}://oauth)를 카카오 SDK에 넘긴다.
 * Expo 58 템플릿은 주소를 AppDelegate 가 아니라 SceneDelegate 로 받는데, 카카오 플러그인은 AppDelegate 만 고쳐서
 * 그대로 두면 카카오톡에서 동의하고 돌아와도 로그인이 끝나지 않는다
 */
const KAKAO_SCENE_HANDLER = `  // 카카오톡 로그인에서 돌아온 주소는 카카오 SDK가 처리한다 (app.config.ts)
  override func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    if let url = URLContexts.first?.url, AuthApi.isKakaoTalkLoginUrl(url) {
      _ = AuthController.handleOpenUrl(url: url)
      return
    }
    super.scene(scene, openURLContexts: URLContexts)
  }
`;

const withKakaoSceneDelegate: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    "ios",
    (modConfig) => {
      const root = modConfig.modRequest.platformProjectRoot;
      const file = join(root, modConfig.modRequest.projectName ?? "app", "SceneDelegate.swift");
      const source = readFileSync(file, "utf8");
      if (source.includes("isKakaoTalkLoginUrl")) return modConfig;
      const patched = source
        .replace(
          "internal import Expo\n",
          "internal import Expo\nimport KakaoSDKAuth\nimport UIKit\n",
        )
        .replace(/\n}\s*$/, `\n\n${KAKAO_SCENE_HANDLER}}\n`);
      writeFileSync(file, patched);
      return modConfig;
    },
  ]);

const SPM_LINE = "$RNGoogleSigninDependencyManager = 'spm'";
const PODFILE_TARGET = /^(target .*do)$/m;

/**
 * GoogleSignIn 을 SPM 으로 받게 한다. 구글 로그인 키가 없으면 그 플러그인이 빠져 이 설정도 빠지는데,
 * 라이브러리는 그대로 연결돼 CocoaPods 와 SPM(Firebase)으로 같은 클래스가 두 벌 들어간다. 그래도 빌드는 조용히 성공한다
 */
export function addGoogleSignInSpm(podfile: string) {
  if (podfile.includes(SPM_LINE)) return podfile;
  if (!PODFILE_TARGET.test(podfile)) {
    throw new Error("Podfile 에서 target 을 찾지 못해 GoogleSignIn SPM 설정을 넣을 수 없어요.");
  }
  return podfile.replace(PODFILE_TARGET, (target) => `${SPM_LINE}\n\n${target}`);
}

const withGoogleSignInSpm = (config: ExpoConfig) =>
  withPodfile(config, (modConfig) => ({
    ...modConfig,
    modResults: {
      ...modConfig.modResults,
      contents: addGoogleSignInSpm(modConfig.modResults.contents),
    },
  }));

/** 광고를 하지 않으니 광고 ID 를 읽지 않는다. Firebase 가 넣는 권한을 뺀다 */
const AD_PERMISSIONS = [
  "com.google.android.gms.permission.AD_ID",
  "android.permission.ACCESS_ADSERVICES_AD_ID",
  "android.permission.ACCESS_ADSERVICES_ATTRIBUTION",
];

const variantConfig = (base: ExpoConfig): ExpoConfig =>
  IS_DEV_APP
    ? {
        ...base,
        name: "파봄(dev)",
        scheme: "pabom-dev",
        ios: {
          ...base.ios,
          bundleIdentifier: "app.pabom.mobile.dev",
          // iOS 로그인 확인 창("…이(가) kakao.com을 사용하여 로그인하려고 합니다")에 나오는 이름
          infoPlist: { ...base.ios?.infoPlist, CFBundleName: "파봄(dev)" },
        },
        android: { ...base.android, package: "app.pabom.mobile.dev" },
      }
    : base;

/**
 * 안드로이드 푸시(FCM) 설정 파일. 운영·개발 앱은 패키지명이 달라 Firebase 앱도 따로라서
 * EAS 환경 변수(파일 형식) GOOGLE_SERVICES_JSON 에 프로필별 파일을 넣는다. 로컬은 파일 경로를 적는다.
 * 없으면 빌드는 되지만 안드로이드에서 푸시 토큰을 받지 못한다
 */
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;

/** iOS Firebase 설정 파일. 번들 ID 마다 다르다. EAS 환경 변수(파일 형식)에 프로필별 파일을 넣는다 */
const iosGoogleServicesFile = process.env.GOOGLE_SERVICE_INFO_PLIST;

/**
 * 이용 통계(Firebase Analytics). 파일이 없어도 빌드되고 켜져야 한다.
 * - analytics 플러그인은 파일이 필요 없고, 빼면 광고 ID(IDFA)를 쓰는 SDK 가 연결돼서 늘 넣는다
 * - app 플러그인은 파일이 없으면 빌드를 멈추고 두 플랫폼이 한 묶음이라, 두 파일이 다 있을 때만 넣는다
 */
const firebaseReady = Boolean(googleServicesFile && iosGoogleServicesFile);

const firebasePlugins: NonNullable<ExpoConfig["plugins"]> = [
  ...(firebaseReady ? ["@react-native-firebase/app"] : []),
  ["@react-native-firebase/analytics", { ios: { withoutAdIdSupport: true } }],
];

const appConfig = ({ config }: ConfigContext): ExpoConfig => {
  const base = variantConfig(config as ExpoConfig);
  const withPlugins: ExpoConfig = {
    ...base,
    extra: { ...base.extra, firebaseReady },
    ios: iosGoogleServicesFile
      ? { ...base.ios, googleServicesFile: iosGoogleServicesFile }
      : base.ios,
    android: {
      ...base.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
      blockedPermissions: [...(base.android?.blockedPermissions ?? []), ...AD_PERMISSIONS],
    },
    plugins: [...(base.plugins ?? []), ...socialLoginPlugins, ...firebasePlugins],
  };
  const withSpm = withGoogleSignInSpm(withPlugins);
  return kakaoAppKey ? withKakaoSceneDelegate(withSpm) : withSpm;
};

export default appConfig;
