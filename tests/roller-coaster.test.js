import { describe, expect, it } from "vitest";
import { energySplit, G, loopTopOk, speedAt, toKmh } from "../src/shared/energy.js";

describe("롤러코스터와 역학적 에너지", () => {
  it("엔진 없이 50m 를 내려오면 시속 110km 를 넘는다", () => {
    expect(speedAt(50, 0)).toBeCloseTo(Math.sqrt(2 * G * 50), 9);
    expect(toKmh(speedAt(50, 0))).toBeGreaterThan(110);
    expect(toKmh(speedAt(50, 0))).toBeLessThan(115);
  });

  it("위치 + 운동 + 열 에너지는 늘 처음 에너지와 같다", () => {
    for (const [height, heat] of [[50, 0], [20, 0], [0, 0], [10, 30000]]) {
      const e = energySplit(1000, 50, height, heat);
      expect(e.potential + e.kinetic + e.heat).toBeCloseTo(e.total, 6);
    }
    // 운동 에너지 ½mv² 는 speedAt 으로 구한 빠르기와 맞는다
    const e = energySplit(1000, 50, 20);
    expect(e.kinetic).toBeCloseTo(0.5 * 1000 * speedAt(50, 20) ** 2, 6);
  });

  it("마찰로 에너지를 잃으면 처음 높이까지 다시 오르지 못한다", () => {
    expect(speedAt(50, 50)).toBe(0);
    expect(speedAt(50, 49, 2)).toBe(0);
    expect(speedAt(50, 47, 2)).toBeGreaterThan(0);
  });

  it("반지름 r 인 고리 꼭대기에서 몸이 의자에 붙으려면 마찰 없이도 2.5r 높이에서 출발해야 한다", () => {
    const r = 10;
    expect(speedAt(2.5 * r, 2 * r) ** 2).toBeCloseTo(G * r, 9); // 딱 2.5r 이면 꼭대기에서 v² = g·r
    expect(loopTopOk(speedAt(2.6 * r, 2 * r), r)).toBe(true);
    expect(loopTopOk(speedAt(2.4 * r, 2 * r), r)).toBe(false);
  });
});
