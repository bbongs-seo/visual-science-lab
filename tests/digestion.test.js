import { describe, expect, it } from "vitest";
import { CLASSROOM_M2, formatElapsed, hoursAt, peristalsis, stageAt, STAGES, TRIP_END, VILLI_AREA_M2 } from "../src/shared/digest.js";

describe("먹은 음식의 여행", () => {
  it("입 → 식도 → 위 → 작은창자 → 큰창자 → 항문 차례로 지나고, 시간은 거꾸로 가지 않는다", () => {
    expect(STAGES.map((s) => s.name)).toEqual(["입", "식도", "위", "작은창자", "큰창자", "항문"]);
    expect(stageAt(0).stage.id).toBe("mouth");
    expect(stageAt(2.5).stage.id).toBe("stomach");
    expect(stageAt(3).stage.id).toBe("small"); // 경계에서는 다음 기관으로 넘어간다
    expect(stageAt(TRIP_END)).toMatchObject({ index: STAGES.length - 1, f: 1 });
    expect(hoursAt(0)).toBe(0);
    expect(hoursAt(TRIP_END)).toBe(30);
    for (let u = 0.05; u <= TRIP_END; u += 0.05) expect(hoursAt(u)).toBeGreaterThanOrEqual(hoursAt(u - 0.05));
  });

  it("위에 2~4시간, 작은창자에 2~6시간, 큰창자에 10시간 넘게 머문다", () => {
    const stay = (id) => {
      const i = STAGES.findIndex((s) => s.id === id);
      return STAGES[i].hours - STAGES[i - 1].hours;
    };
    expect(stay("stomach")).toBeGreaterThanOrEqual(2);
    expect(stay("stomach")).toBeLessThanOrEqual(4);
    expect(stay("small")).toBeGreaterThanOrEqual(2);
    expect(stay("small")).toBeLessThanOrEqual(6);
    expect(stay("large")).toBeGreaterThan(10);
  });

  it("지난 시간을 초·분·시간으로 읽기 쉽게 쓴다", () => {
    expect(formatElapsed(10 / 3600)).toBe("10초");
    expect(formatElapsed(0.5)).toBe("30분");
    expect(formatElapsed(2.5)).toBe("2시간 30분");
    expect(formatElapsed(2.99)).toBe("3시간");
    expect(formatElapsed(20.4)).toBe("20시간");
  });

  it("조임 물결은 시간이 지나면 앞쪽으로 나아가고, 작은창자 벽 넓이는 교실 바닥 절반쯤이다", () => {
    const peakAt = (t) => {
      let best = 0;
      for (let x = 0; x < 1; x += 0.01) if (peristalsis(x, t, 1, 0.3) > peristalsis(best, t, 1, 0.3)) best = x;
      return best;
    };
    expect(peakAt(0.5)).toBeGreaterThan(peakAt(0.1));
    expect(VILLI_AREA_M2 / CLASSROOM_M2).toBeGreaterThan(0.4);
    expect(VILLI_AREA_M2 / CLASSROOM_M2).toBeLessThan(0.5);
  });
});
