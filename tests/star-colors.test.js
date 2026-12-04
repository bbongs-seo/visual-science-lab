import { describe, expect, it } from "vitest";
import { hotMetalName, kelvinRgb, kelvinSlider, NAMED_STARS, peakNm, planckShape, sliderKelvin, starColorName } from "../src/shared/cosmos.js";

describe("별의 색과 온도", () => {
  it("빈의 법칙: 태양은 약 500nm 빛을 가장 세게 내고, 온도가 2배면 파장은 절반", () => {
    expect(peakNm(5800)).toBeCloseTo(500, -1);
    expect(peakNm(12000)).toBeCloseTo(peakNm(6000) / 2, 6);
  });

  it("뜨거운 별은 파란빛이, 차가운 별은 붉은빛이 더 세다", () => {
    expect(planckShape(peakNm(9000), 9000)).toBeCloseTo(1, 6);
    expect(planckShape(450, 20000)).toBeGreaterThan(planckShape(650, 20000));
    expect(planckShape(450, 3500)).toBeLessThan(planckShape(650, 3500));
    const [r1, , b1] = kelvinRgb(3500);
    const [r2, , b2] = kelvinRgb(30000);
    expect(r1).toBeGreaterThan(b1);
    expect(b2).toBeGreaterThan(r2);
  });

  it("이름난 별의 색 이름이 교과서와 같다", () => {
    const names = Object.fromEntries(NAMED_STARS.map((s) => [s.id, starColorName(s.kelvin)]));
    expect(names).toEqual({ betelgeuse: "붉은색", sun: "노란색", sirius: "흰색", rigel: "청백색" });
    expect(starColorName(35000)).toBe("파란색");
    expect(hotMetalName(1000)).toBe("주황색");
  });

  it("막대 위치와 온도는 서로 되돌릴 수 있다", () => {
    expect(sliderKelvin(0)).toBe(3000);
    expect(sliderKelvin(1)).toBeCloseTo(40000, 6);
    expect(sliderKelvin(kelvinSlider(5800))).toBeCloseTo(5800, 6);
  });
});
