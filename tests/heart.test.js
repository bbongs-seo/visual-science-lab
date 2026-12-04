import { describe, expect, it } from "vitest";
import { beatsPerDay, breathRate, CIRCUIT, heartRate, inMan, oxygenAt, valveOpen } from "../src/shared/body.js";

describe("심장과 피의 순환", () => {
  it("쉬기 → 걷기 → 달리기: 심장과 숨이 점점 빨라진다", () => {
    expect(heartRate(0)).toBe(80);
    expect(heartRate(0.25)).toBeCloseTo(95, 9);
    expect(heartRate(1)).toBe(160);
    expect(breathRate(1)).toBeGreaterThan(breathRate(0.5));
    expect(breathRate(0.5)).toBeGreaterThan(breathRate(0));
  });

  it("1분에 70번이면 하루에 약 10만 번", () => {
    expect(beatsPerDay(70)).toBe(100800);
    expect(inMan(beatsPerDay(70))).toBe("10.1만");
    expect(inMan(beatsPerDay(160))).toBe("23만");
  });

  it("폐를 지나며 산소가 많아지고, 온몸을 지나며 줄어든다. 폐동맥에는 산소가 적은 피가 흐른다", () => {
    expect(CIRCUIT.map((s) => s.id)).toEqual(["vc", "ra", "rv", "pa", "lung", "pv", "la", "lv", "aorta", "body"]);
    expect(oxygenAt("pa", 0.5)).toBe(0);
    expect(oxygenAt("lung", 1)).toBe(1);
    expect(oxygenAt("pv", 0)).toBe(1);
    expect(oxygenAt("body", 1)).toBe(0);
  });

  it("심방-심실 판막과 동맥 판막은 한꺼번에 열리지 않는다 (피가 거꾸로 흐르지 않게)", () => {
    for (let p = 0; p < 1; p += 0.005) expect(Math.min(valveOpen(true, p), valveOpen(false, p))).toBe(0);
    expect(valveOpen(false, 0.3)).toBe(1); // 심실이 조일 때 동맥 판막이 열린다
    expect(valveOpen(true, 0.8)).toBe(1); // 쉴 때 심방-심실 판막이 열려 피가 찬다
  });
});
