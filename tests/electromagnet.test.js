import { describe, expect, it } from "vitest";
import { clipCount, magnetField, northEnd } from "../src/shared/magnet.js";

describe("전기로 만드는 자석", () => {
  it("자석 밖의 자기장은 N극에서 나와 S극으로 들어간다", () => {
    const half = 1.75;
    // N극(+x 끝) 바깥 축 위: N극에서 멀어지는 쪽(+x)
    expect(magnetField(3, 0, 0, half, 1).x).toBeGreaterThan(0);
    // S극(-x 끝) 바깥 축 위: S극으로 들어가는 쪽(+x)
    expect(magnetField(-3, 0, 0, half, 1).x).toBeGreaterThan(0);
    // 코일 옆 가운데: 축과 나란히 N극에서 S극 쪽(-x)으로, 옆으로 비껴가지 않는다
    const side = magnetField(0, 0, 2, half, 1);
    expect(side.x).toBeLessThan(0);
    expect(Math.abs(side.z)).toBeLessThan(1e-9);
  });

  it("전지를 뒤집으면 N극과 S극이 바뀌어 자기장 방향이 모두 반대가 된다", () => {
    expect(northEnd(false)).toBe(1);
    expect(northEnd(true)).toBe(-1);
    const a = magnetField(1.2, -0.5, 1.4, 1.75, northEnd(false));
    const b = magnetField(1.2, -0.5, 1.4, 1.75, northEnd(true));
    expect(b.x).toBeCloseTo(-a.x);
    expect(b.y).toBeCloseTo(-a.y);
    expect(b.z).toBeCloseTo(-a.z);
  });

  it("전류가 셀수록, 많이 감을수록 클립을 많이 들고, 쇠못을 빼면 거의 못 든다", () => {
    expect(clipCount(100, 1.5)).toBe(6);
    expect(clipCount(100, 2.5)).toBe(10);
    expect(clipCount(200, 1.5)).toBeGreaterThan(clipCount(100, 1.5));
    expect(clipCount(100, 9)).toBe(12); // 매달릴 자리를 넘지 않는다
    expect(clipCount(100, 3, false)).toBe(0);
    expect(clipCount(100, 0)).toBe(0);
  });
});
