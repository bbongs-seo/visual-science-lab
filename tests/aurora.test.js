import { describe, expect, it } from "vitest";
import { auroraEmission, auroraOvalLatitude, magneticLatitude } from "../src/shared/astro.js";

const SEOUL = [37.57, 126.98];
const TROMSO = [69.65, 18.96];

describe("오로라", () => {
  it("자기 북극에 가까운 트롬쇠는 지자기 위도가 높고, 서울은 낮다", () => {
    expect(magneticLatitude(...TROMSO)).toBeCloseTo(67.5, 0);
    expect(magneticLatitude(...SEOUL)).toBeCloseTo(28.8, 0);
    expect(magneticLatitude(90, 0)).toBeCloseTo(80.7, 5);
  });

  it("태양 활동이 셀수록 오로라 고리가 남쪽으로 내려오지만 Kp 9 로도 서울에는 못 미친다", () => {
    expect(auroraOvalLatitude(0)).toBe(66.5);
    expect(auroraOvalLatitude(9)).toBeCloseTo(48.05, 2);
    expect(auroraOvalLatitude(5)).toBeLessThan(auroraOvalLatitude(4));
    expect(auroraOvalLatitude(12)).toBe(auroraOvalLatitude(9));
    expect(auroraOvalLatitude(9)).toBeGreaterThan(magneticLatitude(...SEOUL) + 15);
  });

  it("높이에 따라 질소는 보라, 산소는 초록과 빨강", () => {
    expect(auroraEmission(90)).toMatchObject({ gas: "질소", color: "보라" });
    expect(auroraEmission(150)).toMatchObject({ gas: "산소", color: "초록", nm: 558 });
    expect(auroraEmission(300)).toMatchObject({ gas: "산소", color: "빨강", nm: 630 });
  });
});
