import { describe, expect, it } from "vitest";
import { BEND_MAX, BICEPS, BODY_COUNTS, handAndFootBones, muscleLength, pullRatio, thickness, TRICEPS } from "../src/shared/skeleton.js";

describe("뼈와 근육", () => {
  it("팔을 굽히면 알통 근육은 짧아지고 팔 뒤쪽 근육은 늘어난다 (근육은 짝을 지어 반대로 움직인다)", () => {
    for (let a = 10; a <= BEND_MAX; a += 10) {
      expect(muscleLength(BICEPS, a)).toBeLessThan(muscleLength(BICEPS, a - 10));
      expect(muscleLength(TRICEPS, a)).toBeGreaterThan(muscleLength(TRICEPS, a - 10));
    }
  });

  it("짧아진 근육은 굵어지고 늘어난 근육은 가늘어진다", () => {
    expect(thickness(BICEPS, 0)).toBe(1);
    expect(thickness(BICEPS, BEND_MAX)).toBeGreaterThan(1.2);
    expect(thickness(TRICEPS, BEND_MAX)).toBeLessThan(1);
  });

  it("공을 쥐고 팔꿈치를 90° 굽혔을 때 알통 근육이 가장 세게(공 무게의 7배) 당긴다", () => {
    expect(pullRatio(90)).toBeCloseTo(7, 9);
    expect(pullRatio(0)).toBeCloseTo(0, 9);
    for (const a of [30, 60, 120, BEND_MAX]) expect(pullRatio(a)).toBeLessThan(pullRatio(90));
    expect(Math.round(pullRatio(70))).toBe(7); // 정보판은 반올림해 "약 7배"로 보여 준다
  });

  it("두 손과 두 발의 뼈를 합치면 어른 뼈 206개의 절반이 넘는다", () => {
    expect(handAndFootBones()).toBe(106);
    expect(handAndFootBones()).toBeGreaterThan(BODY_COUNTS.adultBones / 2);
  });
});
