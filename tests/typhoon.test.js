import { describe, expect, it } from "vitest";
import { pressureFromWind, seaPotentialWind, typhoonLevel, windFromPressure } from "../src/shared/storm.js";

describe("태풍", () => {
  it("기상청 강도: 17m/s 부터 태풍, 25·33·44·54m/s 에서 한 단계씩 올라간다", () => {
    expect(typhoonLevel(16.9)).toBe(0);
    expect(typhoonLevel(17)).toBe(1);
    expect(typhoonLevel(24.9)).toBe(1);
    expect(typhoonLevel(25)).toBe(2);
    expect(typhoonLevel(33)).toBe(3);
    expect(typhoonLevel(43.9)).toBe(3);
    expect(typhoonLevel(44)).toBe(4);
    expect(typhoonLevel(54)).toBe(5);
  });

  it("중심 기압이 낮을수록 바람이 세고, 풍속에서 기압을 거꾸로 구할 수 있다", () => {
    expect(windFromPressure(920)).toBeGreaterThan(50);
    expect(windFromPressure(920)).toBeLessThan(58);
    expect(windFromPressure(1010)).toBe(0);
    expect(windFromPressure(950)).toBeGreaterThan(windFromPressure(980));
    expect(pressureFromWind(windFromPressure(945))).toBeCloseTo(945, 6);
  });

  it("26°C 보다 따뜻한 바다에서만 태풍이 되고, 31°C 바다는 강도 5 태풍까지 키운다", () => {
    expect(seaPotentialWind(26)).toBe(17);
    expect(typhoonLevel(seaPotentialWind(25))).toBe(0);
    expect(seaPotentialWind(23)).toBe(0);
    expect(typhoonLevel(seaPotentialWind(29.5))).toBe(4);
    expect(typhoonLevel(seaPotentialWind(31))).toBe(5);
  });
});
