import { describe, expect, it } from "vitest";
import {
  angleForHour,
  dayLength,
  eclipseAt,
  moonPhaseName,
  dayToDate,
  describeDay,
  describeDuration,
  noonAltitude,
  seasonOf,
  sunDeclination,
  describeHour,
  describeTide,
  signedAngleAround,
  solarHour,
  tideLevel,
  lunarDayToPhase,
  phaseToLunarDay,
  moonLitFraction,
  moonPhasePath,
  PLANETS,
  SEOUL_LAT,
  starAltAz,
  WORLDS,
  jumpHeight,
  airTime,
  scaleReading,
  simulateLaunch,
  ORBIT_SPEED,
  ESCAPE_SPEED,
  lightSeconds,
  planeSeconds,
  describeSeconds,
  DESTINATIONS,
} from "../src/shared/astro.js";

const Y = { x: 0, y: 1, z: 0 };

describe("signedAngleAround", () => {
  it("three.js rotation.y 와 같은 방향(+x → -z)을 + 로 잰다", () => {
    expect(signedAngleAround({ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, Y)).toBeCloseTo(Math.PI / 2);
    expect(signedAngleAround({ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, Y)).toBeCloseTo(-Math.PI / 2);
  });

  it("축 방향 성분은 무시한다 (위도가 높아도 경도 차이만 본다)", () => {
    expect(signedAngleAround({ x: 1, y: 0, z: 0 }, { x: 0.3, y: 5, z: 0 }, Y)).toBeCloseTo(0);
  });
});

describe("solarHour · angleForHour", () => {
  it("태양을 정면으로 보면 낮 12시, 자전 방향으로 90도 더 가면 저녁 6시", () => {
    expect(solarHour(0)).toBeCloseTo(12);
    expect(solarHour(Math.PI / 2)).toBeCloseTo(18);
    expect(solarHour(-Math.PI / 2)).toBeCloseTo(6);
    expect(solarHour(Math.PI)).toBeCloseTo(0);
    expect(solarHour(5 * Math.PI)).toBeCloseTo(0);
  });

  it("angleForHour 는 solarHour 의 역함수다", () => {
    for (const hour of [0.5, 7, 12, 18.25, 23]) {
      expect(solarHour(angleForHour(hour))).toBeCloseTo(hour);
    }
  });
});

describe("describeHour", () => {
  it.each([
    [0, "밤 12시"],
    [3.9, "새벽 3시"],
    [7, "아침 7시"],
    [10, "오전 10시"],
    [12.5, "낮 12시"],
    [15, "오후 3시"],
    [18, "저녁 6시"],
    [22, "밤 10시"],
  ])("%s시 → %s", (hour, text) => {
    expect(describeHour(hour)).toBe(text);
  });
});

describe("tideLevel · describeTide", () => {
  it("달 쪽과 그 반대쪽은 밀물, 직각 방향은 썰물", () => {
    expect(tideLevel(0)).toBeCloseTo(1);
    expect(tideLevel(Math.PI)).toBeCloseTo(1);
    expect(tideLevel(Math.PI / 2)).toBeCloseTo(-1);
  });

  it("중간 물높이에서는 변화 방향으로 들물·날물을 구분한다", () => {
    expect(describeTide(0.9, true).key).toBe("high");
    expect(describeTide(-0.9, false).key).toBe("low");
    expect(describeTide(0, true).key).toBe("rising");
    expect(describeTide(0, false).key).toBe("falling");
  });
});

describe("계절 계산", () => {
  const SEOUL = 37.57;

  it("하지·동지·춘분에 태양이 적도에서 벗어난 각", () => {
    expect(sunDeclination(171)).toBeCloseTo(23.44, 1);
    expect(sunDeclination(171 + 182.5)).toBeCloseTo(-23.44, 1);
    expect(Math.abs(sunDeclination(79))).toBeLessThan(1.5);
  });

  it("서울의 한낮 해 높이와 낮 길이: 여름에 높고 길다", () => {
    expect(noonAltitude(SEOUL, 23.44)).toBeCloseTo(75.87, 1);
    expect(noonAltitude(SEOUL, -23.44)).toBeCloseTo(28.99, 1);
    expect(dayLength(SEOUL, 23.44)).toBeCloseTo(14.6, 1);
    expect(dayLength(SEOUL, -23.44)).toBeCloseTo(9.4, 1);
    expect(dayLength(SEOUL, 0)).toBeCloseTo(12, 5);
  });

  it("북극은 하지에 백야, 동지에 극야", () => {
    expect(dayLength(89, 23.44)).toBe(24);
    expect(dayLength(89, -23.44)).toBe(0);
  });

  it.each([
    [0, "1월 1일", "겨울"],
    [58, "2월 28일", "겨울"],
    [59, "3월 1일", "봄"],
    [171, "6월 21일 하지", "여름"],
    [355, "12월 22일 동지", "겨울"],
    [364, "12월 31일", "겨울"],
    [365, "1월 1일", "겨울"],
  ])("%s일째 → %s (%s)", (day, text, season) => {
    expect(describeDay(day)).toBe(text);
    expect(seasonOf(day)).toBe(season);
  });

  it("시간 표시", () => {
    expect(describeDuration(14.6)).toBe("14시간 36분");
    expect(dayToDate(31)).toEqual({ month: 2, date: 1 });
  });
});

describe("일식·월식", () => {
  const sizes = { orbit: 5, earthRadius: 1, moonRadius: 0.27 }; // space.js SCALE

  it.each([
    [0, "solar", "total"],
    [3, "solar", "partial"],
    [30, "solar", null],
    [180, "lunar", "total"],
    [188, "lunar", "partial"],
    [150, "lunar", null],
    [100, "lunar", null],
  ])("달이 %s도에 있으면 %s %s", (deg, type, kind) => {
    const result = eclipseAt(deg, sizes);
    expect(result.type).toBe(type);
    expect(result.kind).toBe(kind);
  });

  it("일식은 한가운데일수록 해가 많이 가려진다", () => {
    expect(eclipseAt(0, sizes).reveal).toBe(0);
    expect(eclipseAt(3, sizes).reveal).toBeGreaterThan(0);
    expect(eclipseAt(3, sizes).reveal).toBeLessThan(1);
  });

  it.each([
    [0, "삭"],
    [45, "초승달"],
    [90, "상현달"],
    [180, "보름달"],
    [270, "하현달"],
    [320, "그믐달"],
    [359, "삭"],
  ])("%s도 → %s", (deg, name) => {
    expect(moonPhaseName(deg)).toBe(name);
  });
});

describe("달의 모양 변화", () => {
  it.each([
    [1, "삭"],
    [3, "초승달"],
    [8, "상현달"],
    [15, "보름달"],
    [23, "하현달"],
    [27, "그믐달"],
  ])("음력 %d일 → %s", (day, name) => {
    expect(moonPhaseName(lunarDayToPhase(day))).toBe(name);
  });

  it("음력 날짜와 위치각은 서로 되돌릴 수 있다", () => {
    for (const day of [1, 8, 15, 22.5, 30]) expect(phaseToLunarDay(lunarDayToPhase(day))).toBeCloseTo(day, 6);
  });

  it("밝은 부분: 삭 0, 반달 절반, 보름 전부", () => {
    expect(moonLitFraction(0)).toBeCloseTo(0, 6);
    expect(moonLitFraction(90)).toBeCloseTo(0.5, 6);
    expect(moonLitFraction(180)).toBeCloseTo(1, 6);
  });

  it("차오르는 달은 오른쪽, 기우는 달은 왼쪽 반원이 밝다", () => {
    // 첫 호의 sweep 플래그: 위에서 아래로 오른쪽(1)·왼쪽(0)으로 돈다
    expect(moonPhasePath(40, 50, 50, 20)).toMatch(/^M 50 30 A 20 20 0 0 1 50 70/);
    expect(moonPhasePath(320, 50, 50, 20)).toMatch(/^M 50 30 A 20 20 0 0 0 50 70/);
    // 반달은 경계가 곧은 선(가로 반지름 0)
    expect(moonPhasePath(90, 50, 50, 20)).toContain("A 0.00 20");
  });
});

describe("태양계", () => {
  it("가장 큰 행성은 목성, 가장 먼 행성은 해왕성, 지구와 크기가 가장 비슷한 행성은 금성", () => {
    const byId = Object.fromEntries(PLANETS.map((p) => [p.id, p]));
    expect(PLANETS.reduce((a, b) => (b.size > a.size ? b : a)).id).toBe("jupiter");
    expect(PLANETS.reduce((a, b) => (b.distance > a.distance ? b : a)).id).toBe("neptune");
    const others = PLANETS.filter((p) => p.id !== "earth");
    expect(others.reduce((a, b) => (Math.abs(b.size - 1) < Math.abs(a.size - 1) ? b : a)).id).toBe("venus");
    expect(byId.earth).toMatchObject({ size: 1, distance: 1, year: 1 });
  });

  it("태양에서 멀수록 한 바퀴 도는 데 오래 걸린다", () => {
    PLANETS.slice(1).forEach((p, i) => expect(p.year).toBeGreaterThan(PLANETS[i].year));
  });
});

describe("별자리", () => {
  it("북극성은 언제나 북쪽 하늘, 서울 위도만큼의 높이에 있다", () => {
    for (const lst of [0, 6, 12, 18]) {
      const { alt, az } = starAltAz(2.53, 89.26, lst);
      expect(Math.abs(alt - SEOUL_LAT)).toBeLessThan(1); // 북극성은 천구의 북극에서 0.7도쯤 떨어져 있다
      expect(Math.min(az, 360 - az)).toBeLessThan(1.5);
    }
  });

  it("자오선을 지나는 별은 정남쪽(적위가 위도보다 작을 때)에서 가장 높다", () => {
    const { alt, az } = starAltAz(6, 0, 6);
    expect(alt).toBeCloseTo(90 - SEOUL_LAT, 5);
    expect(az).toBeCloseTo(180, 5);
  });

  it("북쪽 하늘의 별은 북극성 둘레를 시계 반대 방향으로 돈다", () => {
    // 북극성 위쪽(자오선 위)에 있던 별은 시간이 지나면 왼쪽(서쪽)으로 간다
    const now = starAltAz(12, 60, 12);
    const later = starAltAz(12, 60, 14);
    expect(now.az).toBeCloseTo(0, 5);
    expect(later.az).toBeGreaterThan(180); // 북쪽에서 서쪽 방향
  });
});

describe("우주 호기심", () => {
  it("중력이 작을수록 높이, 오래 뛴다: 지구 50cm → 달 약 3m", () => {
    const g = Object.fromEntries(WORLDS.map((w) => [w.id, w.g]));
    expect(jumpHeight(g.earth)).toBeCloseTo(0.5, 5);
    expect(jumpHeight(g.moon)).toBeCloseTo(3.03, 1);
    expect(jumpHeight(g.jupiter)).toBeLessThan(0.25);
    expect(airTime(g.pluto)).toBeGreaterThan(airTime(g.earth) * 15);
    expect(scaleReading(30, g.moon)).toBeCloseTo(5, 0);
  });

  it("대포알: 초속 7.9km 쯤이면 지구를 돌고, 11.2km 를 넘으면 탈출한다", () => {
    expect(ORBIT_SPEED).toBeCloseTo(7.9, 1);
    expect(ESCAPE_SPEED).toBeCloseTo(11.2, 1);
    expect(simulateLaunch(5).outcome).toBe("fall");
    expect(simulateLaunch(7.9).outcome).toBe("orbit");
    expect(simulateLaunch(10).outcome).toBe("orbit");
    expect(simulateLaunch(11.5).outcome).toBe("escape");
    expect(simulateLaunch(7).landedAt).toBeGreaterThan(simulateLaunch(4).landedAt);
  });

  it("빛의 여행: 달 1.3초, 태양 8분 19초 / 비행기로 태양까지 약 19년", () => {
    expect(describeSeconds(lightSeconds(384400))).toBe("1.3초");
    expect(describeSeconds(lightSeconds(1.496e8))).toBe("8분 19초");
    expect(describeSeconds(planeSeconds(1.496e8))).toBe("19년");
    expect(describeSeconds(lightSeconds(2.4e19))).toBe("254만 년");
    expect(describeSeconds(planeSeconds(2.37e19))).toBe("3조 년");
  });

  it("목적지는 가까운 차례이고, 가장 가까운 별까지 빛으로 약 4.2년", () => {
    DESTINATIONS.slice(1).forEach((d, i) => expect(d.km).toBeGreaterThan(DESTINATIONS[i].km));
    expect(describeSeconds(lightSeconds(DESTINATIONS.find((d) => d.id === "proxima").km))).toBe("4.2년");
  });
});
