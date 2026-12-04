import { describe, expect, it } from "vitest";
import { crystalCount, crystalSizeMm, crystalSizeText, DEEP_UNTIL, glassFraction, igneousRock } from "../src/shared/earth.js";

describe("결정이 크게 자라는 비밀", () => {
  it("천천히 식을수록 결정이 크고, 심성암과 화산암 경계에서 1mm", () => {
    expect(crystalSizeMm(0)).toBe(20);
    expect(crystalSizeMm(DEEP_UNTIL)).toBeCloseTo(1, 6);
    expect(crystalSizeMm(0.1)).toBeGreaterThan(crystalSizeMm(0.3));
    expect(crystalSizeMm(0.8)).toBeCloseTo(0.05, 6);
  });

  it("빨리 식을수록 같은 넓이에 결정이 훨씬 많고, 아주 빨리 식으면 유리가 된다", () => {
    expect(crystalCount(0, 120)).toBe(36);
    expect(crystalCount(0.5, 120)).toBeGreaterThan(crystalCount(0.2, 120) * 10);
    expect(glassFraction(0.5)).toBe(0);
    expect(glassFraction(1)).toBe(1);
    expect(crystalCount(1, 120)).toBe(0);
  });

  it("식는 빠르기와 마그마 색으로 화성암 이름이 정해진다", () => {
    expect(igneousRock(0.1, false).name).toBe("화강암");
    expect(igneousRock(0.1, true).name).toBe("반려암");
    expect(igneousRock(0.6, false).name).toBe("유문암");
    expect(igneousRock(0.6, true).name).toBe("현무암");
    expect(igneousRock(0.97, false).name).toBe("흑요석");
  });

  it("결정 크기를 cm·mm 글자로 바꾼다", () => {
    expect(crystalSizeText(20)).toBe("약 2cm");
    expect(crystalSizeText(3.2)).toBe("약 3mm");
    expect(crystalSizeText(0.3)).toBe("1mm보다 작아요");
  });
});
