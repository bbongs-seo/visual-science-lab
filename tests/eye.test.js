import { describe, expect, it } from "vitest";
import { blindSpotRange, distanceAt, focusPower, formatDistance, lensImage, lightRatio, pupilStep } from "../src/shared/vision.js";

describe("눈이 보는 방법", () => {
  it("망막에 맺히는 상은 거꾸로이고, 가까운 물체를 보려면 굴절력이 더 커야 한다", () => {
    const near = lensImage(0.25, 0.1, focusPower(0.25));
    expect(near.v * 1000).toBeCloseTo(17, 6); // 초점을 맞추면 상이 망막(17 mm)에 맺힌다
    expect(near.y).toBeLessThan(0); // 위로 선 물체가 아래로 뒤집혀 맺힌다
    expect(focusPower(0.25)).toBeGreaterThan(focusPower(6));
    // 먼 곳에 맞춘 채로 가까운 것을 보면 상이 망막 뒤로 가서 흐려진다
    expect(lensImage(0.25, 0.1, focusPower(6)).v * 1000).toBeGreaterThan(17);
  });

  it("거리 막대: 왼쪽 끝 15 cm, 오른쪽 끝 6 m", () => {
    expect(formatDistance(distanceAt(0))).toBe("15 cm");
    expect(formatDistance(distanceAt(1))).toBe("6.0 m");
    expect(formatDistance(0.999)).toBe("1.0 m");
  });

  it("동공은 밝아지면 빠르게 작아지고 어두워지면 천천히 커진다. 지름이 4배면 빛은 16배", () => {
    const shrunk = 7 - pupilStep(7, 3, 0.5);
    const grown = pupilStep(3, 7, 0.5) - 3;
    expect(shrunk).toBeGreaterThan(grown);
    expect(lightRatio(8, 2)).toBe(16);
  });

  it("맹점 실험: 십자와 점 사이 거리의 약 3~4.3배 떨어지면 점이 사라진다", () => {
    const [near, far] = blindSpotRange(8);
    expect(near).toBeCloseTo(24.6, 1);
    expect(far).toBeCloseTo(34.7, 1);
  });
});
