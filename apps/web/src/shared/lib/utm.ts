/** 받아들이는 UTM 과 GA config 이름. 여기 없는 쿼리는 하나도 넘기지 않는다 */
const CAMPAIGN_FIELDS = {
  utm_source: "campaign_source",
  utm_medium: "campaign_medium",
  utm_campaign: "campaign_name",
  utm_id: "campaign_id",
  utm_term: "campaign_term",
  utm_content: "campaign_content",
} as const;

type UtmKey = keyof typeof CAMPAIGN_FIELDS;
export type Campaign = Partial<Record<(typeof CAMPAIGN_FIELDS)[UtmKey], string>>;

const UTM_KEYS = Object.keys(CAMPAIGN_FIELDS) as UtmKey[];

/** 글자·숫자와 광고 도구가 쓰는 기호만. @ = & ? < 가 들면 이메일·주소·다른 값일 수 있다 */
const ALLOWED = /^[\p{L}\p{M}\p{N} _.+~\-|()[\]{}:,!/%]{1,100}$/u;

/** 휴대폰 번호 (010-1234-5678, +82 10 1234 5678). 긴 광고 ID 의 일부는 치지 않는다 */
const PHONE = /(^|\D)(\+?82[ .-]?0?|0)1[016789][ .-]?\d{3,4}[ .-]?\d{4}(\D|$)/;

/** 링크를 만든 사람이 적은 값이라 개인정보가 섞일 수 있다. 그렇게 보이면 버린다 */
const isSafe = (value: string) =>
  value.trim() !== "" && ALLOWED.test(value) && !value.includes("://") && !PHONE.test(value);

const safeUtm = (valueOf: (key: UtmKey) => string | null | undefined) =>
  UTM_KEYS.flatMap((key) => {
    const value = valueOf(key);
    return value && isSafe(value) ? [[key, value] as const] : [];
  });

/** 들어온 주소의 쿼리 → GA 캠페인 값. 주소는 정리해 보내므로 어디서 왔는지는 이 값으로만 알 수 있다 */
export function campaignOf(search: string): Campaign {
  const params = new URLSearchParams(search);
  return Object.fromEntries(
    safeUtm((key) => params.get(key)).map(([key, value]) => [CAMPAIGN_FIELDS[key], value]),
  );
}

/** 다른 화면으로 넘길 때 UTM 만 남긴 쿼리. 없으면 빈 글자 */
export function utmQuery(searchParams: Record<string, string | string[] | undefined>) {
  const kept = safeUtm((key) => [searchParams[key]].flat()[0]);
  return kept.length ? `?${new URLSearchParams(kept.map(([key, value]) => [key, value]))}` : "";
}
