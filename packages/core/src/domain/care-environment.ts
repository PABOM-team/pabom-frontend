import type { SpeciesId } from "./species";

export type EnvironmentRange = { min: number; max: number };

/** 종별 적정 온습도. 가이드라인에 없는 항목은 비워 둔다 */
export type CareEnvironment = {
  hotZone?: EnvironmentRange;
  coolZone?: EnvironmentRange;
  humidity?: EnvironmentRange;
};

/**
 * 관리 가이드라인 v1.2 의 종별 적정 온습도.
 * TODO 백엔드가 API-11 에 환경 값을 주면 그 응답으로 바꾼다 (지금은 제안 단계라 프론트 값으로 둔다)
 */
const CARE_ENVIRONMENT: Record<SpeciesId, CareEnvironment> = {
  leopard_gecko: {
    hotZone: { min: 31, max: 32 },
    coolZone: { min: 25, max: 29 },
    humidity: { min: 30, max: 40 },
  },
  // 크레스티드 게코는 일광욕 자리가 필요 없어 핫존이 없다
  crested_gecko: {
    coolZone: { min: 26, max: 28 },
    humidity: { min: 50, max: 70 },
  },
};

/** 종의 적정 온습도. 값이 하나도 없으면 null */
export function careEnvironment(speciesId: SpeciesId): CareEnvironment | null {
  const env = CARE_ENVIRONMENT[speciesId];
  return env && Object.values(env).some(Boolean) ? env : null;
}

export type CareEnvironmentCell = { key: keyof CareEnvironment; label: string; value: string };

const CELLS: { key: keyof CareEnvironment; label: string; unit: string }[] = [
  { key: "hotZone", label: "핫존", unit: "°C" },
  { key: "coolZone", label: "쿨존", unit: "°C" },
  { key: "humidity", label: "습도", unit: "%" },
];

/** 적정 환경 카드 칸 (핫존 · 쿨존 · 습도). 가이드라인에 없는 항목은 칸째 뺀다 */
export function careEnvironmentCells(env: CareEnvironment | null): CareEnvironmentCell[] {
  return CELLS.flatMap(({ key, label, unit }) => {
    const range = env?.[key];
    return range ? [{ key, label, value: `${range.min}~${range.max}${unit}` }] : [];
  });
}
