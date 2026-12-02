import { configureAnalytics } from "@pabom/core/analytics/analytics";

type App = typeof import("@react-native-firebase/app");
type Analytics = typeof import("@react-native-firebase/analytics");

export type Firebase = Pick<App, "getApps"> &
  Pick<
    Analytics,
    | "getAnalytics"
    | "logEvent"
    | "logScreenView"
    | "resetAnalyticsData"
    | "setAnalyticsCollectionEnabled"
    | "setConsent"
    | "setDefaultEventParameters"
    | "setUserProperty"
  >;

type StartOptions = {
  enabled: boolean;
  appEnv: "prod" | "dev";
  /** 네이티브 모듈이 없는 개발 앱에서는 불러오는 것만으로 예외가 난다. 그래서 여기서 부른다 */
  load: () => Firebase;
};

const warn = (error: unknown) => {
  if (process.env.NODE_ENV !== "production") console.warn("[analytics]", error);
};

/**
 * 켜진 빌드에서만 Firebase Analytics 로 보낸다. 파일이 없거나 꺼진 빌드, 네이티브 모듈이 없는 개발 앱에서는
 * 아무것도 보내지 않고, 어떤 경우에도 앱이 켜지는 것을 막지 않는다
 */
export function startAnalytics({ enabled, appEnv, load }: StartOptions) {
  configureAnalytics(undefined);
  try {
    const firebase = load();
    // Firebase 설정 파일이 없는 빌드
    if (firebase.getApps().length === 0) return;
    const analytics = firebase.getAnalytics();

    if (!enabled) {
      // 켠 값이 기기에 저장되므로, 끈 빌드로 업데이트해도 멈추도록 명시해서 끈다
      firebase.setAnalyticsCollectionEnabled(analytics, false).catch(warn);
      return;
    }

    const label = () => firebase.setDefaultEventParameters(analytics, { app_env: appEnv });

    const setUp = async () => {
      await firebase.setConsent(analytics, {
        analytics_storage: true,
        ad_storage: false,
        ad_user_data: false,
        ad_personalization: false,
      });
      await label();
      await firebase.setAnalyticsCollectionEnabled(analytics, true);
    };
    const ready = setUp();
    ready.catch(warn);

    // 수집이 켜지기 전에 보낸 이벤트는 버려지므로 켜진 뒤에 순서대로 보낸다. 켜지 못했으면 보내지 않는다
    const send = (run: () => unknown) => void ready.then(run).catch(warn);

    configureAnalytics({
      event: (name, params) => send(() => firebase.logEvent(analytics, name, params)),
      screen: (screen) => {
        if (!screen) return;
        send(() =>
          firebase.logScreenView(analytics, {
            screen_name: screen.name,
            screen_class: screen.name,
          }),
        );
      },
      // 초기화하면 이벤트 기본값도 지워진다
      reset: () => send(() => firebase.resetAnalyticsData(analytics).then(label)),
      userProperty: (name, value) => send(() => firebase.setUserProperty(analytics, name, value)),
    });
  } catch (error) {
    configureAnalytics(undefined);
    warn(error);
  }
}
