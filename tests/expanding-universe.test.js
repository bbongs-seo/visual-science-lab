import { describe, expect, it } from "vitest";
import { lightName, recessionSpeed, seenFrom, stretchedWavelength } from "../src/shared/cosmos.js";

const length = (v) => Math.hypot(...v);

describe("점점 커지는 우주", () => {
  it("1억 광년 떨어진 은하는 초속 약 2,100km로 멀어지고, 2배·3배 먼 은하는 2배·3배 빠르다 (허블 법칙)", () => {
    expect(recessionSpeed(1)).toBeGreaterThan(2100);
    expect(recessionSpeed(1)).toBeLessThan(2200);
    expect(recessionSpeed(2) / recessionSpeed(1)).toBeCloseTo(2, 9);
    expect(recessionSpeed(3) / recessionSpeed(1)).toBeCloseTo(3, 9);
  });

  it("어느 은하에서 바라봐도 다른 은하까지 거리가 똑같이 늘어난다 (중심이 없다)", () => {
    const galaxies = [[0, 0, 0], [1.5, 0, 0.4], [-2, 0.3, -1], [3, -0.2, 2.5]];
    for (const from of galaxies) {
      for (const to of galaxies) {
        expect(length(seenFrom(from, to, 2.5))).toBeCloseTo(2.5 * length(seenFrom(from, to, 1)), 9);
      }
    }
    expect(seenFrom([1, 0, 0], [1, 0, 0], 3)).toEqual([0, 0, 0]); // 자기 자신은 제자리
  });

  it("늘어난 공간을 지나 온 빛은 파장이 길어져 붉은 쪽으로 간다 (적색 이동)", () => {
    expect(lightName(420)).toBe("보랏빛");
    expect(lightName(stretchedWavelength(420, 1.6))).toBe("붉은빛");
    expect(lightName(stretchedWavelength(420, 2))).toBe("적외선");
  });
});
