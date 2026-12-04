import { describe, expect, it } from "vitest";
import { burnsUpInAir, craterDiameter, EARTH_G, impactorMass, lengthText, tntRatio, tonText } from "../src/shared/impact.js";

describe("달에 생기는 구덩이", () => {
  it("구덩이는 돌보다 수십 배 넓고, 돌이 클수록 구덩이도 커진다", () => {
    const sizes = [1, 10, 100, 1000];
    const craters = sizes.map((size) => craterDiameter(size));
    craters.forEach((d, i) => {
      expect(d / sizes[i]).toBeGreaterThan(15);
      expect(d / sizes[i]).toBeLessThan(120);
      if (i) expect(d).toBeGreaterThan(craters[i - 1]);
    });
    expect(craterDiameter(20)).toBeGreaterThan(1000); // 20m 돌이면 1km 넘는 구덩이
    expect(craterDiameter(15)).toBeLessThan(1000);
  });

  it("미국 애리조나 운석 구덩이(약 1.2km): 50m 쇳덩이 운석이 지구에 부딪치면 1~2km", () => {
    const d = craterDiameter(50, { gravity: EARTH_G, density: 7800, speed: 12800, angle: 45 });
    expect(d).toBeGreaterThan(1000);
    expect(d).toBeLessThan(2000);
    // 같은 돌이라도 끌어당기는 힘이 센 지구에서는 구덩이가 더 작다
    expect(craterDiameter(100, { gravity: EARTH_G })).toBeLessThan(craterDiameter(100));
    // 비스듬히 부딪치면 조금 작아질 뿐 거의 같은 크기 (그리고 둥글다)
    expect(craterDiameter(100, { angle: 30 }) / craterDiameter(100)).toBeCloseTo(0.79, 2);
  });

  it("초속 20km 돌은 같은 무게 폭약보다 약 48배 센 에너지를 지닌다", () => {
    expect(tntRatio()).toBeCloseTo(47.8, 1);
    expect(impactorMass(1)).toBeCloseTo(1571, 0); // 지름 1m 돌 ≈ 1.6톤
    expect(burnsUpInAir(10)).toBe(true);
    expect(burnsUpInAir(100)).toBe(false);
  });

  it("길이와 무게를 읽기 쉬운 글자로 바꾼다", () => {
    expect(lengthText(1.26)).toBe("1.3m");
    expect(lengthText(652.2)).toBe("652m");
    expect(lengthText(1120)).toBe("1.1km");
    expect(lengthText(23686)).toBe("24km");
    expect(tonText(impactorMass(1))).toBe("1.6톤");
    expect(tonText(impactorMass(10))).toBe("1,600톤");
    expect(tonText(impactorMass(100))).toBe("160만 톤");
    expect(tonText(impactorMass(1000))).toBe("16억 톤");
  });
});
