import { describe, expect, it } from "vitest";
import { driftKm, millionYearsText, OPEN_MA, oceanWidthKm, seafloorAge } from "../src/shared/earth.js";

describe("대륙을 움직이는 판", () => {
  it("1년에 1cm씩 100만 년 움직이면 10km, 남대서양은 지금 약 5,200km", () => {
    expect(driftKm(1, 1)).toBe(10);
    expect(driftKm(2, OPEN_MA)).toBe(2600);
    expect(oceanWidthKm(OPEN_MA)).toBe(5200);
    expect(oceanWidthKm(0)).toBe(0);
  });

  it("바다 밑바닥은 해령에서 멀수록 오래됐고, 해령 양쪽이 똑같다", () => {
    expect(seafloorAge(0)).toBe(0);
    expect(seafloorAge(1300)).toBe(65);
    expect(seafloorAge(-1300)).toBe(seafloorAge(1300));
    expect(seafloorAge(driftKm(2, OPEN_MA))).toBe(OPEN_MA);
  });

  it("백만 년 단위를 억·만 년 글자로 바꾼다", () => {
    expect(millionYearsText(130)).toBe("1억 3000만 년");
    expect(millionYearsText(100)).toBe("1억 년");
    expect(millionYearsText(45)).toBe("4500만 년");
    expect(millionYearsText(5)).toBe("500만 년");
  });
});
