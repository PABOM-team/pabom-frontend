const GA_HOST =
  /^((.+\.)?google-analytics\.com|(.+\.)?googletagmanager\.com|analytics\.google\.com)$/;

/** GA 스크립트와 수집 요청의 호스트. 서비스 워커가 캐시하거나 다시 보내면 숫자가 어긋난다 */
export const isAnalyticsHost = (hostname: string) => GA_HOST.test(hostname);
