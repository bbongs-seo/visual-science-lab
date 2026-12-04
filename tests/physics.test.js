import { describe, expect, it } from "vitest";
import {
  airMass,
  rainbowAngle,
  rainbowPeak,
  scatterOdds,
  shadowScale,
  skyColors,
  sunColor,
  traceDroplet,
  waterIndex,
} from "../src/shared/optics.js";
import { createAirfoil } from "../src/shared/flow.js";
import { breeze, conductStep, coastTemps, evaporationRate, ROOM, waterState } from "../src/shared/matter.js";
import {
  CRUST_DRAWN,
  depositHeight,
  depthAtDrawn,
  drawnRadius,
  EARTH_LAYERS,
  EARTH_RADIUS_KM,
  erosionDepth,
  frontKm,
  layerAt,
  MOUTH,
  slopeAt,
  strataAt,
  temperatureAt,
  travelTime,
  volcanoStage,
} from "../src/shared/earth.js";
import { FULL_STRING_CM, NOTES, stringLength } from "../src/shared/sound.js";

describe("하늘과 노을", () => {
  it("햇빛이 지나는 공기 길이: 한낮 1배, 지평선 약 38배", () => {
    expect(airMass(90)).toBeCloseTo(1, 2);
    expect(airMass(0)).toBeGreaterThan(35);
    expect(airMass(0)).toBeLessThan(40);
    expect(airMass(30)).toBeCloseTo(2, 1);
  });

  it("한낮의 해는 거의 하얗고, 해 질 녘 해는 빨강 > 초록 > 파랑", () => {
    const noon = sunColor(70);
    expect(Math.min(noon.r, noon.g, noon.b)).toBeGreaterThan(0.8);
    const sunset = sunColor(1);
    expect(sunset.r).toBe(1);
    expect(sunset.g).toBeLessThan(0.5);
    expect(sunset.b).toBeLessThan(sunset.g);
  });

  it("한낮 머리 위 하늘은 파랗다", () => {
    const { zenith } = skyColors(60);
    expect(zenith.b).toBe(1);
    expect(zenith.r).toBeLessThan(0.4);
  });

  it("공기에 막 들어온 곳에서는 파란빛이 가장 많이 흩어지고, 노을 때 길 끝에서는 빨간빛이 앞선다", () => {
    const entry = scatterOdds(0, 5);
    expect(entry.b).toBeGreaterThan(entry.g);
    expect(entry.g).toBeGreaterThan(entry.r);
    const deep = scatterOdds(1, 0);
    expect(deep.r).toBeGreaterThan(deep.b);
    expect(deep.strength).toBeLessThan(entry.strength);
  });
});

describe("무지개", () => {
  it("물의 굴절률: 보라가 빨강보다 크다", () => {
    expect(waterIndex(680)).toBeCloseTo(1.331, 3);
    expect(waterIndex(410)).toBeCloseTo(1.3425, 3);
  });

  it("빨강은 약 42도, 보라는 약 40.6도에서 빛이 가장 많이 모인다", () => {
    expect(rainbowPeak(waterIndex(680)).angle).toBeCloseTo(42.3, 0);
    expect(rainbowPeak(waterIndex(410)).angle).toBeCloseTo(40.6, 0);
    expect(rainbowPeak(waterIndex(680)).b).toBeCloseTo(0.86, 1);
  });

  it("물방울 속 길을 따라가면 나온 빛의 각이 공식과 같다", () => {
    const n = waterIndex(550);
    for (const b of [0.2, 0.6, 0.86, 0.95]) {
      const { points, out } = traceDroplet(b, n);
      points.forEach(([x, y]) => expect(Math.hypot(x, y)).toBeCloseTo(1, 6));
      const back = (Math.acos(-out[0]) * 180) / Math.PI; // 들어온 방향(+x)의 반대와 이루는 각
      expect(back).toBeCloseTo(rainbowAngle(b, n), 4);
    }
  });
});

describe("날개 둘레 흐름", () => {
  const wing = createAirfoil();

  it("멀리서는 바람 그대로(속도 1)", () => {
    const [u, v] = wing.velocity(-40, 25);
    expect(Math.hypot(u, v)).toBeCloseTo(1, 1);
  });

  it("날개 윗면 공기가 아랫면보다 빠르고, 양력이 위로 생긴다", () => {
    const top = Math.hypot(...wing.velocity(0, 0.55));
    const bottom = Math.hypot(...wing.velocity(0, -0.35));
    expect(top).toBeGreaterThan(1);
    expect(bottom).toBeLessThan(top);
    expect(wing.lift).toBeGreaterThan(0);
  });

  it("날개 모양: 뒷전은 (2, 0), 시위는 약 4, 날개 안은 흐름이 없다", () => {
    const outline = wing.outline();
    expect(outline[0][0]).toBeCloseTo(2, 3);
    expect(outline[0][1]).toBeCloseTo(0, 3);
    const xs = outline.map(([x]) => x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(3.8);
    expect(wing.inside(0, 0.15)).toBe(true);
    expect(wing.inside(0, 2)).toBe(false);
  });
});

describe("그림자 크기", () => {
  it("빛이 물체에 가까울수록 그림자가 커진다", () => {
    expect(shadowScale(2, 6)).toBe(3);
    expect(shadowScale(6, 10)).toBeLessThan(shadowScale(2, 6));
    expect(shadowScale(100, 101)).toBeCloseTo(1, 1);
  });
});

describe("물의 상태 변화", () => {
  it.each([
    [-10, "solid"],
    [0, "liquid"],
    [25, "liquid"],
    [99, "liquid"],
    [100, "gas"],
  ])("%d°C → %s", (celsius, key) => {
    expect(waterState(celsius).key).toBe(key);
  });

  it("증발은 차가운 물에서도 일어나지만 뜨거울수록 빠르다", () => {
    expect(evaporationRate(0)).toBeGreaterThan(0);
    expect(evaporationRate(90)).toBeGreaterThan(evaporationRate(20) * 5);
  });
});

describe("소리의 높낮이", () => {
  it("높은 도는 낮은 도의 두 배로 떨리고, 줄은 절반 길이다", () => {
    expect(NOTES.at(-1).hz / NOTES[0].hz).toBeCloseTo(2, 2);
    expect(stringLength(NOTES[0].hz)).toBe(FULL_STRING_CM);
    expect(stringLength(NOTES.at(-1).hz)).toBeCloseTo(FULL_STRING_CM / 2, 1);
  });

  it("높은 음일수록 줄이 짧다", () => {
    const lengths = NOTES.map((n) => stringLength(n.hz));
    lengths.slice(1).forEach((length, i) => expect(length).toBeLessThan(lengths[i]));
  });
});

describe("땅의 변화", () => {
  it("화산: 마그마가 차오르면 땅이 먼저 흔들리고, 가득 차면 분화한다", () => {
    expect(volcanoStage(0)).toBe("quiet");
    expect(volcanoStage(0.4)).toBe("rising");
    expect(volcanoStage(0.7)).toBe("quake");
    expect(volcanoStage(1)).toBe("erupt");
  });

  it("지층: 아래층부터 차례로 쌓이고, 다 쌓인 뒤에 솟아올라 깎인다", () => {
    const early = strataAt(0.1);
    expect(early.filled[0]).toBeGreaterThan(early.filled.at(-1));
    expect(strataAt(0.69).uplift).toBe(0);
    expect(strataAt(0.7).filled.every((f) => f === 1)).toBe(true);
    expect(strataAt(1)).toMatchObject({ uplift: 1, erosion: 1, shellBuried: true });
    expect(strataAt(0.05).shellBuried).toBe(false);
  });
});

describe("바닷가 바람", () => {
  it("땅은 바다보다 낮과 밤의 온도 차이가 크다", () => {
    const day = coastTemps(15);
    const night = coastTemps(3);
    expect(day.land - night.land).toBeGreaterThan(Math.abs(day.sea - night.sea) * 3);
  });

  it("낮에는 바다에서 땅으로(해풍), 밤에는 땅에서 바다로(육풍) 분다", () => {
    expect(breeze(14).key).toBe("sea");
    expect(breeze(2).key).toBe("land");
  });
});

describe("열의 이동(전도)", () => {
  const heat = (conductivity, seconds) => {
    let temps = Array(20).fill(ROOM);
    for (let t = 0; t < seconds; t += 0.05) temps = conductStep(temps, { conductivity, hot: 300, dt: 0.05 });
    return temps;
  };

  it("불 쪽부터 뜨거워지고, 금속은 나무보다 열이 훨씬 빨리 퍼진다", () => {
    const metal = heat(20, 10);
    const wood = heat(0.3, 10);
    expect(metal[2]).toBeGreaterThan(metal[15]);
    expect(metal[15]).toBeGreaterThan(wood[15] + 20);
    expect(wood[15]).toBeLessThan(ROOM + 1);
  });

  it("값이 튀지 않는다 (불보다 뜨겁거나 방보다 차가워지지 않는다)", () => {
    const temps = heat(200, 3);
    temps.forEach((t) => {
      expect(t).toBeLessThanOrEqual(300.001);
      expect(t).toBeGreaterThanOrEqual(ROOM - 0.001);
    });
  });
});

describe("흐르는 물과 땅", () => {
  it("상류는 가파르고 많이 깎이며, 하류 하구에는 모래가 쌓인다", () => {
    expect(slopeAt(-8)).toBeGreaterThan(slopeAt(5) * 3);
    expect(erosionDepth(-8, 1)).toBeGreaterThan(erosionDepth(5, 1) * 3);
    expect(depositHeight(MOUTH, 1)).toBeGreaterThan(depositHeight(-5, 1) * 100);
    expect(erosionDepth(-8, 0)).toBe(0);
  });
});

describe("지구 속 네 층", () => {
  it("깊이마다 맞는 층이 나오고, 경계에서 다음 층으로 넘어간다", () => {
    expect(layerAt(0).id).toBe("crust");
    expect(layerAt(35).id).toBe("mantle");
    expect(layerAt(2899).id).toBe("mantle");
    expect(layerAt(2900).id).toBe("outer");
    expect(layerAt(5100).id).toBe("inner");
    expect(layerAt(EARTH_RADIUS_KM).id).toBe("inner");
    expect(EARTH_LAYERS.filter((l) => l.state === "액체").map((l) => l.id)).toEqual(["outer"]);
  });

  it("깊이 들어갈수록 뜨겁다", () => {
    const depths = [0, 20, 35, 1000, 2900, 4000, 5100, EARTH_RADIUS_KM];
    const temps = depths.map(temperatureAt);
    temps.slice(1).forEach((t, i) => expect(t).toBeGreaterThanOrEqual(temps[i]));
  });

  it("화면 반지름: 겉은 1, 중심은 0, 지각만 부풀리고 서로 되돌릴 수 있다", () => {
    expect(drawnRadius(0)).toBe(1);
    expect(drawnRadius(EARTH_RADIUS_KM)).toBeCloseTo(0, 9);
    expect(drawnRadius(35)).toBeCloseTo(1 - CRUST_DRAWN, 9);
    // 외핵 경계는 실제 비율(약 0.55)과 거의 같다
    expect(drawnRadius(2900)).toBeCloseTo((EARTH_RADIUS_KM - 2900) / EARTH_RADIUS_KM, 1);
    for (const depth of [0, 10, 35, 800, 2900, 6000]) expect(depthAtDrawn(drawnRadius(depth))).toBeCloseTo(depth, 6);
  });
});

describe("지진파 P파와 S파", () => {
  it("P파가 S파보다 먼저 오고, 멀수록 도착 차이가 커진다", () => {
    expect(travelTime("P", 100)).toBeLessThan(travelTime("S", 100));
    const gap = (km) => travelTime("S", km) - travelTime("P", km);
    expect(gap(300)).toBeGreaterThan(gap(100));
  });

  it("S파는 액체를 지나가지 못하고, P파는 액체에서 느려진다", () => {
    const liquid = { from: 40, to: 60 };
    expect(travelTime("S", 30, liquid)).toBeCloseTo(30 / 3.5, 9);
    expect(travelTime("S", 80, liquid)).toBe(Infinity);
    expect(travelTime("P", 80, liquid)).toBeGreaterThan(travelTime("P", 80));
    expect(frontKm("S", 1000, liquid)).toBe(40);
  });

  it("frontKm 은 travelTime 을 되돌린다", () => {
    const liquid = { from: 40, to: 60 };
    for (const km of [10, 40, 50, 60, 90]) expect(frontKm("P", travelTime("P", km, liquid), liquid)).toBeCloseTo(km, 6);
  });
});
