import { describe, expect, it } from "vitest";
import { BOTTOM_M, colorLeft, depthAt, EVEREST_M, lightLeft, pressureAtm, sliderAt, thumbKg, waterTemp, weightLike, zoneAt } from "../src/shared/ocean.js";

describe("깊은 바닷속으로", () => {
  it("10m 마다 1기압: 10m 는 2기압, 가장 깊은 곳은 약 1,100기압이고 엄지손톱 위에 작은 자동차 한 대만큼 눌린다", () => {
    expect(pressureAtm(0)).toBe(1);
    expect(pressureAtm(10)).toBe(2);
    expect(pressureAtm(BOTTOM_M)).toBeGreaterThan(1050);
    expect(pressureAtm(BOTTOM_M)).toBeLessThan(1150);
    expect(thumbKg(0)).toBeCloseTo(1, 1);
    expect(thumbKg(BOTTOM_M)).toBeGreaterThan(1000);
    expect(weightLike(thumbKg(BOTTOM_M)).text).toContain("자동차");
    expect(weightLike(thumbKg(0)).text).toContain("우유");
  });

  it("빨간빛은 20m 안에 거의 사라지고, 파란빛이 가장 깊이 들어가며, 200m 에는 햇빛이 약 1% 남는다", () => {
    expect(colorLeft("red", 12)).toBeLessThan(0.03);
    expect(colorLeft("red", 2)).toBeGreaterThan(0.5);
    expect(colorLeft("orange", 12)).toBeGreaterThan(colorLeft("red", 12));
    expect(colorLeft("green", 12)).toBeGreaterThan(colorLeft("yellow", 12));
    expect(lightLeft("blue", 200)).toBeGreaterThan(0.005);
    expect(lightLeft("blue", 200)).toBeLessThan(0.02);
    expect(lightLeft("blue", 1000)).toBeLessThan(1e-9); // 1,000m 아래는 햇빛이 없는 것과 같다
  });

  it("에베레스트산(8,849m)을 해구에 넣어도 위로 물이 약 2km 남는다", () => {
    expect(BOTTOM_M - EVEREST_M).toBeGreaterThan(1900);
    expect(BOTTOM_M - EVEREST_M).toBeLessThan(2200);
  });

  it("깊이 막대: 양 끝이 물 위와 바닥이고 깊이↔막대가 서로 되돌아가며, 수온은 바닥에서 1~4°C, 층 이름이 맞다", () => {
    expect(depthAt(0)).toBe(0);
    expect(depthAt(1000)).toBe(BOTTOM_M);
    expect(depthAt(sliderAt(650))).toBeCloseTo(650, 6);
    expect(waterTemp(0)).toBeGreaterThan(20);
    expect(waterTemp(BOTTOM_M)).toBeGreaterThanOrEqual(1);
    expect(waterTemp(BOTTOM_M)).toBeLessThanOrEqual(4);
    expect(zoneAt(100).name).toBe("햇빛 드는 층");
    expect(zoneAt(2000).name).toBe("한밤 층");
    expect(zoneAt(BOTTOM_M).name).toBe("해구");
  });
});
