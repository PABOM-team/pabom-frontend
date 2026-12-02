import type { AnalyticsTransport, Screen } from "@pabom/core/analytics/analytics";
import type { Campaign } from "./utm";

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

/** 탈퇴한 뒤 다음에 페이지를 열 때 GA 쿠키를 지우라는 표시 */
export const RESET_KEY = "pabom-analytics-reset";

/** gtag 는 배열이 아니라 arguments 객체만 명령으로 읽는다 */
export function browserGtag(..._args: unknown[]) {
  window.dataLayer ??= [];
  // oxlint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
}

type GtagOptions = {
  measurementId: string;
  origin: string;
  referrer: string;
  /** dev 는 개발자 트래픽으로 표시해 운영 숫자에서 뺀다 */
  appEnv: "prod" | "dev";
  /** 어느 캠페인 링크로 들어왔는지 (UTM) */
  campaign: Campaign;
  gtag: (...args: unknown[]) => void;
  storage: Pick<Storage, "setItem"> | undefined;
};

/** 이름 없는 화면(로그인 콜백 등)의 주소 */
const UNNAMED: Screen = { name: "other", path: "/" };

/**
 * GA4 gtag 전송기. 실제 주소 대신 정리한 주소만 보낸다.
 * user_engagement·session_start 처럼 GA 가 스스로 보내는 이벤트에는 이벤트별 값이 붙지 않아,
 * 주소를 set 으로 config 보다 먼저 넣고 화면이 바뀔 때마다 갱신한다
 */
export function createGtagTransport({
  measurementId,
  origin,
  referrer,
  appEnv,
  campaign,
  gtag,
  storage,
}: GtagOptions): AnalyticsTransport {
  const pageOf = ({ name, path }: Screen) => ({
    page_location: `${origin}${path}`,
    page_title: name,
  });
  let page = pageOf(UNNAMED);

  const moveTo = (screen: Screen) => {
    page = pageOf(screen);
    gtag("set", { ...page, page_referrer: referrer, app_env: appEnv });
  };

  gtag("js", new Date());
  moveTo(UNNAMED);
  gtag("config", measurementId, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    ...campaign,
    // false 로 넣어도 디버그로 보므로 운영에서는 키를 뺀다
    ...(appEnv === "dev" ? { debug_mode: true } : {}),
  });

  return {
    event: (name, params) => gtag("event", name, { ...params, ...page }),
    screen: (screen) => {
      moveTo(screen ?? UNNAMED);
      if (screen) gtag("event", "page_view", { ...page, app_env: appEnv });
    },
    // 떠 있는 gtag 가 같은 값으로 다시 쓸 수 있어 여기서 지우지 않는다
    reset: () => storage?.setItem(RESET_KEY, "1"),
    userProperty: (name, value) => gtag("set", "user_properties", { [name]: value }),
  };
}

/** 로그인하러 다녀온 곳은 유입 경로가 아니다 */
const LOGIN_HOST =
  /^(accounts\.kakao\.com|kauth\.kakao\.com|accounts\.google\.com|(dev\.)?api\.pabom\.app)$/;

/** 어디서 왔는지는 사이트까지만 보낸다. 주소의 경로·쿼리에는 검색어나 로그인 코드가 들어 있을 수 있다 */
export function cleanReferrer(referrer: string, ownHost: string) {
  try {
    const { protocol, hostname, origin } = new URL(referrer);
    const external = hostname !== ownHost && !LOGIN_HOST.test(hostname);
    return /^https?:$/.test(protocol) && external ? `${origin}/` : "";
  } catch {
    return "";
  }
}

/** GA 쿠키를 지우는 document.cookie 문자열. GA 는 상위 도메인에 쿠키를 두므로 거기까지 지운다 */
export function expiredGaCookies(cookie: string, hostname: string) {
  const labels = hostname.split(".");
  const domains = labels.slice(0, -1).map((_, i) => labels.slice(i).join("."));
  return cookie
    .split("; ")
    .map((pair) => pair.split("=")[0]!)
    .filter((name) => /^_ga(_[A-Z0-9]+)?$/.test(name))
    .flatMap((name) => [
      `${name}=; Max-Age=0; Path=/`,
      ...domains.map((domain) => `${name}=; Max-Age=0; Path=/; Domain=${domain}`),
    ]);
}
