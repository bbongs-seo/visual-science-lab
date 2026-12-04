import { describe, expect, it } from "vitest";
import { airDensity, balloonLift, charlesVolume, pressureAt } from "../src/shared/matter.js";

describe("열기구와 기체의 성질", () => {
  it("공기 1m³ 무게: 20°C 에서 약 1.2kg, 100°C 에서 약 0.95kg", () => {
    expect(airDensity(20)).toBeCloseTo(1.204, 2);
    expect(airDensity(100)).toBeCloseTo(0.946, 2);
    expect(airDensity(100)).toBeLessThan(airDensity(20));
  });

  it("샤를 법칙: 0°C 공기를 273°C 로 데우면 부피가 2배, 식히면 다시 줄어든다", () => {
    expect(charlesVolume(1, 0, 273.15)).toBeCloseTo(2, 5);
    expect(charlesVolume(2800, 20, 100)).toBeCloseTo(2800 * (373.15 / 293.15), 5);
    expect(charlesVolume(charlesVolume(5, 15, 90), 90, 15)).toBeCloseTo(5, 9);
  });

  it("2,800m³ 풍선: 안 100°C·바깥 20°C 면 700kg 넘게 들어 올리고, 온도가 같으면 0", () => {
    const lift = balloonLift(2800, 100, 20);
    expect(lift).toBeGreaterThan(700);
    expect(lift).toBeLessThan(760);
    expect(balloonLift(2800, 20, 20)).toBeCloseTo(0, 9);
    expect(2800 * airDensity(20)).toBeGreaterThan(3000); // 풍선 속 공기만 3톤이 넘는다
  });

  it("높이 올라갈수록 공기가 묽어져 같은 온도에서도 뜨는 힘이 줄어든다", () => {
    expect(pressureAt(0)).toBe(101325);
    expect(pressureAt(5500) / pressureAt(0)).toBeCloseTo(0.52, 1);
    expect(balloonLift(2800, 100, 15, pressureAt(2000))).toBeLessThan(balloonLift(2800, 100, 15));
  });
});
