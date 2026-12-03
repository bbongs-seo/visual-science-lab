import { describe, expect, it } from "vitest";
import {
  ADDRESS,
  ADDRESS_KM,
  canLift,
  centerKind,
  horizonRadius,
  rocketStep,
  sheetDepth,
  SHEET_EDGE,
  surfaceRadius,
  KARMAN_KM,
} from "../src/shared/cosmos.js";

describe("블랙홀 고무판", () => {
  it("무거울수록 가운데가 더 깊게 꺼지고, 가장자리는 평평하다", () => {
    expect(sheetDepth(SHEET_EDGE, 0.5)).toBeCloseTo(0, 6);
    expect(sheetDepth(0, 1)).toBeLessThan(sheetDepth(0, 0.5));
    expect(sheetDepth(0, 0.5)).toBeLessThan(sheetDepth(0, 0));
    expect(sheetDepth(1, 0.3)).toBeLessThan(sheetDepth(4, 0.3));
  });

  it("별 → 중성자별 → 블랙홀, 블랙홀만 사건의 지평선이 있다", () => {
    expect(centerKind(0.1).key).toBe("star");
    expect(centerKind(0.6).key).toBe("neutron");
    expect(centerKind(1).key).toBe("blackhole");
    expect(horizonRadius(0.6)).toBe(0);
    expect(horizonRadius(1)).toBeGreaterThan(0);
    expect(surfaceRadius(0.1)).toBeGreaterThan(surfaceRadius(0.6));
  });
});

describe("우주 주소", () => {
  it("단계마다 이름과 크기가 있고, 위로 갈수록 크다", () => {
    expect(ADDRESS).toHaveLength(ADDRESS_KM.length);
    ADDRESS_KM.slice(1).forEach((km, i) => expect(km).toBeGreaterThan(ADDRESS_KM[i] * 10));
  });
});

describe("로켓", () => {
  const fly = (thrust, seconds) => {
    let s = { height: 0, speed: 0, fuel: 1 };
    for (let t = 0; t < seconds; t += 0.05) s = rocketStep(s, thrust, 0.05);
    return s;
  };

  it("밀어 올리는 힘이 무게보다 작으면 뜨지 않는다", () => {
    expect(canLift(0.3)).toBe(false);
    expect(fly(0.3, 5).height).toBe(0);
  });

  it("힘이 셀수록 높이 올라가고, 연료를 쓸수록 가벼워져 점점 빨라진다", () => {
    expect(canLift(0.6)).toBe(true);
    expect(fly(1, 10).height).toBeGreaterThan(fly(0.6, 10).height);
    const early = fly(1, 2);
    const later = fly(1, 4);
    expect(later.speed - early.speed).toBeGreaterThan(early.speed);
  });

  it("가장 세게 쏘면 연료가 떨어지기 전에 우주(100km)에 닿는다", () => {
    let s = { height: 0, speed: 0, fuel: 1 };
    let reached = false;
    for (let t = 0; t < 200 && !reached; t += 0.05) {
      s = rocketStep(s, 1, 0.05);
      reached = s.height > KARMAN_KM * 1000;
    }
    expect(reached).toBe(true);
  });
});
