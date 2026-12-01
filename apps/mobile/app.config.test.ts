import type { ExpoConfig } from "expo/config";
import { afterEach, describe, expect, it, vi } from "vitest";
import appJson from "./app.json";

const KEYS = [
  "APP_VARIANT",
  "GOOGLE_SERVICES_JSON",
  "GOOGLE_SERVICE_INFO_PLIST",
  "EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY",
  "EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID",
];

/** 환경 변수는 파일을 불러올 때 읽으니 매번 새로 불러온다 */
async function load(env: Record<string, string> = {}): Promise<ExpoConfig> {
  KEYS.forEach((key) => vi.stubEnv(key, env[key]));
  vi.resetModules();
  const { default: appConfig } = await import("./app.config");
  return appConfig({ config: structuredClone(appJson.expo) } as never);
}

const entry = (config: ExpoConfig, name: string) =>
  (config.plugins ?? []).find((plugin) => [plugin].flat()[0] === name);

afterEach(() => vi.unstubAllEnvs());

describe("GoogleSignIn 을 SPM 으로 받기", () => {
  const PODFILE = "require 'json'\n\ntarget 'pabom' do\n  use_expo_modules!\nend\n";

  it("구글 로그인 키가 없어도 target 앞에 설정을 넣는다", async () => {
    const { addGoogleSignInSpm } = await import("./app.config");
    expect(addGoogleSignInSpm(PODFILE)).toBe(
      "require 'json'\n\n$RNGoogleSigninDependencyManager = 'spm'\n\ntarget 'pabom' do\n  use_expo_modules!\nend\n",
    );
  });

  it("두 번 돌려도 한 줄이다", async () => {
    const { addGoogleSignInSpm } = await import("./app.config");
    const once = addGoogleSignInSpm(PODFILE);
    expect(addGoogleSignInSpm(once)).toBe(once);
  });

  it("플러그인이 cocoapods 로 적어 둔 줄이 있으면 spm 이 이기게 뒤에 넣는다", async () => {
    const { addGoogleSignInSpm } = await import("./app.config");
    const podfile = `$RNGoogleSigninDependencyManager = 'cocoapods'\n${PODFILE}`;
    const out = addGoogleSignInSpm(podfile);
    expect(out.lastIndexOf("'spm'")).toBeGreaterThan(out.lastIndexOf("'cocoapods'"));
    expect(out.lastIndexOf("'spm'")).toBeLessThan(out.indexOf("target 'pabom'"));
  });

  it("넣을 자리가 없으면 조용히 지나가지 않고 멈춘다", async () => {
    const { addGoogleSignInSpm } = await import("./app.config");
    expect(() => addGoogleSignInSpm("platform :ios\n")).toThrow(/Podfile/);
  });
});

describe("Firebase 설정 파일", () => {
  it.each([
    ["둘 다 없으면", {}, false],
    ["Android 만 있으면", { GOOGLE_SERVICES_JSON: "./a.json" }, false],
    ["iOS 만 있으면", { GOOGLE_SERVICE_INFO_PLIST: "./b.plist" }, false],
    [
      "둘 다 있으면",
      { GOOGLE_SERVICES_JSON: "./a.json", GOOGLE_SERVICE_INFO_PLIST: "./b.plist" },
      true,
    ],
  ] as [string, Record<string, string>, boolean][])(
    "%s Firebase app 플러그인을 맞게 넣고 뺀다",
    async (_, env, expected) => {
      const config = await load(env);
      expect(Boolean(entry(config, "@react-native-firebase/app"))).toBe(expected);
      expect(config.android?.googleServicesFile).toBe(env.GOOGLE_SERVICES_JSON);
      expect(config.ios?.googleServicesFile).toBe(env.GOOGLE_SERVICE_INFO_PLIST);
    },
  );
});

describe("늘 들어가는 설정", () => {
  it.each([
    ["운영 앱", {}],
    ["dev 앱", { APP_VARIANT: "development" }],
    [
      "로그인 키가 있는 앱",
      {
        EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY: "k",
        EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: "1-a.apps.googleusercontent.com",
      },
    ],
  ] as [string, Record<string, string>][])(
    "%s: 광고 ID 없이, 동적 프레임워크로",
    async (_, env) => {
      const config = await load(env);
      expect(entry(config, "@react-native-firebase/analytics")).toEqual([
        "@react-native-firebase/analytics",
        { ios: { withoutAdIdSupport: true } },
      ]);
      expect(entry(config, "expo-build-properties")).toEqual([
        "expo-build-properties",
        {
          ios: { useFrameworks: "dynamic" },
          android: {
            extraMavenRepos: ["https://devrepo.kakao.com/nexus/content/groups/public/"],
          },
        },
      ]);
      expect(config.android?.blockedPermissions).toContain(
        "com.google.android.gms.permission.AD_ID",
      );
    },
  );

  it("앱마다 번들 ID 는 그대로다", async () => {
    expect((await load()).ios?.bundleIdentifier).toBe("app.pabom.mobile");
    const dev = await load({ APP_VARIANT: "development" });
    expect(dev.ios?.bundleIdentifier).toBe("app.pabom.mobile.dev");
    expect(dev.android?.package).toBe("app.pabom.mobile.dev");
  });

  it("Podfile 을 고치는 단계가 붙는다", async () => {
    const config = (await load()) as ExpoConfig & { mods?: { ios?: { podfile?: unknown } } };
    expect(config.mods?.ios?.podfile).toBeTypeOf("function");
  });
});
