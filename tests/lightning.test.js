import { describe, expect, it } from "vitest";
import { boltVsSun, distanceFromDelay, lightDelay, roughKm, thunderDelay } from "../src/shared/storm.js";

describe("번개와 천둥", () => {
  it("3km 밖 번개의 천둥은 약 8.8초 뒤, 바로 위 번개는 바로 들린다", () => {
    expect(thunderDelay(3)).toBeCloseTo(8.82, 2);
    expect(thunderDelay(0)).toBe(0);
    expect(thunderDelay(10)).toBeGreaterThan(29);
  });

  it("센 초로 거리를 거꾸로 구하고, '3초에 약 1km' 어림과 거의 같다", () => {
    expect(distanceFromDelay(thunderDelay(4.5))).toBeCloseTo(4.5, 9);
    expect(distanceFromDelay(3)).toBeCloseTo(1.02, 2);
    expect(Math.abs(roughKm(6) - distanceFromDelay(6))).toBeLessThan(0.05);
  });

  it("빛은 10km 를 10만분의 1초도 안 걸려 오고, 번개 길은 태양 표면보다 약 5배 뜨겁다", () => {
    expect(lightDelay(10)).toBeLessThan(0.00004);
    expect(thunderDelay(1) / lightDelay(1)).toBeGreaterThan(800000);
    expect(boltVsSun()).toBeGreaterThan(5);
    expect(boltVsSun()).toBeLessThan(6);
  });
});
