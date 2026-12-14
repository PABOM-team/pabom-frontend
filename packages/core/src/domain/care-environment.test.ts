import { describe, expect, it } from "vitest";
import { careEnvironment, careEnvironmentCells } from "./care-environment";

describe("careEnvironment", () => {
  it("레오파드 게코는 핫존 · 쿨존 · 습도가 모두 있다", () => {
    expect(careEnvironment("leopard_gecko")).toEqual({
      hotZone: { min: 31, max: 32 },
      coolZone: { min: 25, max: 29 },
      humidity: { min: 30, max: 40 },
    });
  });

  it("크레스티드 게코는 핫존이 없다", () => {
    expect(careEnvironment("crested_gecko")?.hotZone).toBeUndefined();
  });
});

describe("careEnvironmentCells", () => {
  it("값을 범위와 단위로 적는다", () => {
    expect(careEnvironmentCells(careEnvironment("leopard_gecko"))).toEqual([
      { key: "hotZone", label: "핫존", value: "31~32°C" },
      { key: "coolZone", label: "쿨존", value: "25~29°C" },
      { key: "humidity", label: "습도", value: "30~40%" },
    ]);
  });

  it("가이드라인에 없는 항목은 칸을 뺀다", () => {
    expect(careEnvironmentCells(careEnvironment("crested_gecko"))).toEqual([
      { key: "coolZone", label: "쿨존", value: "26~28°C" },
      { key: "humidity", label: "습도", value: "50~70%" },
    ]);
  });

  it("값이 없으면 빈 목록", () => {
    expect(careEnvironmentCells(null)).toEqual([]);
    expect(careEnvironmentCells({})).toEqual([]);
  });
});
