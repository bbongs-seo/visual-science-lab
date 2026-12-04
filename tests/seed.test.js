import { describe, expect, it } from "vitest";
import { BEAN_DAYS, canGrow, canSprout, cotyledonFood, leafBirthDay, rootLength, seedSwell, stageAt, stemLength, trueLeafCount } from "../src/shared/plant.js";

describe("강낭콩의 한살이", () => {
  it("싹이 트려면 물과 알맞은 온도가 필요하고 빛은 없어도 된다. 자라려면 빛도 필요하다", () => {
    expect(canSprout({ water: true, warm: true })).toBe(true);
    expect(canSprout({ water: false })).toBe(false);
    expect(canSprout({ warm: false })).toBe(false);
    expect(canSprout({ light: false })).toBe(true);
    expect(canGrow({ light: false })).toBe(false);
    expect(seedSwell(3, { water: false })).toBe(1); // 마른 씨는 부풀지 않는다
    expect(seedSwell(3)).toBeCloseTo(1.3, 5);
  });

  it("뿌리가 먼저 나오고, 떡잎은 그 뒤에 땅 위로 올라온다", () => {
    expect(rootLength(BEAN_DAYS.emerge)).toBeGreaterThan(5);
    expect(BEAN_DAYS.root).toBeLessThan(BEAN_DAYS.emerge);
    expect(rootLength(1)).toBe(0);
    expect(rootLength(60, 16)).toBe(16); // 상자 바닥에서 멈춘다
    expect(stageAt(3).key).toBe("root");
    expect(stageAt(8).key).toBe("cotyledon");
  });

  it("떡잎 속 양분은 줄어들고, 빛을 가리면 더 빨리 바닥난다", () => {
    expect(cotyledonFood(0)).toBe(1);
    expect(cotyledonFood(10)).toBeLessThan(cotyledonFood(5));
    expect(cotyledonFood(BEAN_DAYS.cotyledonDrop)).toBeCloseTo(0, 5);
    expect(cotyledonFood(14, { light: false })).toBeLessThan(cotyledonFood(14));
    expect(cotyledonFood(30, { water: false })).toBe(1);
  });

  it("줄기는 40cm 안쪽으로 자라고, 본잎이 늘어난 뒤 꽃·꼬투리·새 씨 순서로 한살이를 마친다", () => {
    expect(stemLength(BEAN_DAYS.end)).toBeGreaterThan(30);
    expect(stemLength(BEAN_DAYS.end)).toBeLessThan(35);
    expect(trueLeafCount(12)).toBe(2);
    expect(trueLeafCount(40)).toBeGreaterThan(trueLeafCount(20));
    expect(trueLeafCount(40, { light: false })).toBe(0);
    expect(leafBirthDay(1)).toBeGreaterThan(14);
    expect(leafBirthDay(6)).toBeLessThan(BEAN_DAYS.pod);
    const order = [1, 3, 8, 12, 30, 42, 60, 85, 90].map((d) => stageAt(d).key);
    expect(order).toEqual(["swell", "root", "cotyledon", "trueLeaf", "grow", "flower", "pod", "ripe", "end"]);
  });
});
