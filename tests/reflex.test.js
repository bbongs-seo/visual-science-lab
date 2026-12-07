import { describe, expect, it } from "vitest";
import { CONSCIOUS, FEEL, judgeTap, kmh, pathTime, REFLEX, stepAt, summarize, timesSlower } from "../src/shared/nerve.js";

describe("자극과 반응", () => {
  it("척수 반사는 약 0.05초, 보고 누르기는 0.2~0.3초: 반사가 몇 배 빠르다", () => {
    expect(pathTime(REFLEX)).toBeGreaterThan(0.03);
    expect(pathTime(REFLEX)).toBeLessThan(0.05);
    expect(pathTime(CONSCIOUS)).toBeGreaterThan(0.2);
    expect(pathTime(CONSCIOUS)).toBeLessThan(0.3);
    expect(timesSlower(pathTime(CONSCIOUS))).toBeGreaterThanOrEqual(4);
  });

  it("손이 먼저 움직이고, 뇌가 '뜨거워!'를 느끼는 건 그 뒤다", () => {
    expect(pathTime(FEEL)).toBeGreaterThan(pathTime(REFLEX));
    expect(FEEL.slice(0, 2)).toEqual(REFLEX.slice(0, 2)); // 같은 감각 신경에서 갈라진다
  });

  it("신호가 지금 어느 단계에 있는지 찾는다", () => {
    expect(stepAt(REFLEX, -0.01).index).toBe(-1);
    expect(stepAt(REFLEX, 0).index).toBe(0);
    const mid = stepAt(REFLEX, 0.005 + 0.8 / 60 / 2); // 감각 신경 한가운데
    expect(mid.index).toBe(1);
    expect(mid.progress).toBeCloseTo(0.5, 6);
    expect(stepAt(REFLEX, 1).index).toBe(REFLEX.length);
    expect(kmh(100)).toBe(360);
  });

  it("반응 속도 재기: 바뀌기 전이나 0.1초 안에 누르면 '너무 빨라요'로 세지 않는다", () => {
    expect(judgeTap(null, 1000)).toEqual({ early: true });
    expect(judgeTap(1000, 1060).early).toBe(true);
    expect(judgeTap(1000, 1250)).toEqual({ early: false, seconds: 0.25 });
    expect(summarize([0.3, 0.24, 0.27])).toEqual({ average: expect.closeTo(0.27, 9), best: 0.24 });
  });
});
