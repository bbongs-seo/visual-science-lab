/* 물질 레슨용 순수 함수 (three.js 없이 테스트 가능) */

/** 1기압에서 물의 온도(°C) → 상태. 0°C 에서 얼고 녹으며, 100°C 에서 끓는다 */
export function waterState(celsius) {
  if (celsius < 0) return { key: "solid", name: "얼음", kind: "고체" };
  if (celsius < 100) return { key: "liquid", name: "물", kind: "액체" };
  return { key: "gas", name: "수증기", kind: "기체" };
}

/** 물 표면에서 알갱이가 날아가는(증발) 빠르기: 0°C 에서도 조금, 끓는점에 가까울수록 빠르다 (초당 확률) */
export const evaporationRate = (celsius) => 0.003 + 0.05 * Math.max(0, Math.min(celsius, 100) / 100) ** 2;

/* ---------------------------------------------------------
   바닷가 바람: 땅은 빨리 데워지고 빨리 식고, 바다는 천천히 바뀐다
   --------------------------------------------------------- */

const TAU = Math.PI * 2;

/** 시각(0~24) → 바닷가 땅과 바다 공기의 온도(°C). 땅은 오후 3시, 바다는 오후 5시쯤 가장 따뜻하다 */
export function coastTemps(hour) {
  return {
    land: 22 + 9 * Math.sin(((hour - 9) / 24) * TAU),
    sea: 21 + 1.5 * Math.sin(((hour - 11) / 24) * TAU),
  };
}

/** 바람은 차가운(무거운) 공기 쪽에서 따뜻한 쪽으로 분다: 낮에는 바다→땅(해풍), 밤에는 땅→바다(육풍) */
export function breeze(hour) {
  const { land, sea } = coastTemps(hour);
  const diff = land - sea;
  if (Math.abs(diff) < 1) return { key: "calm", diff };
  return { key: diff > 0 ? "sea" : "land", diff };
}

/* ---------------------------------------------------------
   열의 이동: 막대를 칸으로 나눠 이웃 칸끼리 온도를 나눈다 (전도)
   --------------------------------------------------------- */

export const ROOM = 20;

/** temps 를 dt 초만큼 데운다. 0번 칸은 불 쪽 끝(hot °C), conductivity 가 클수록 열이 빨리 퍼진다 */
export function conductStep(temps, { conductivity, hot, dt, loss = 0.04 }) {
  const steps = Math.max(1, Math.ceil((conductivity * dt) / 0.4)); // 한 번에 너무 많이 나누면 값이 튄다
  const h = dt / steps;
  const next = temps.slice();
  for (let s = 0; s < steps; s += 1) {
    next[0] = hot;
    const prev = next.slice();
    for (let i = 1; i < prev.length; i += 1) {
      const right = i + 1 < prev.length ? prev[i + 1] : prev[i]; // 끝은 막혀 있다
      next[i] = prev[i] + h * (conductivity * (prev[i - 1] - 2 * prev[i] + right) - loss * (prev[i] - ROOM));
    }
  }
  return next;
}

/* ---------------------------------------------------------
   열기구: 데운 공기는 부피가 늘어(샤를 법칙) 묽어지고, 그만큼 가벼워져 뜬다
   --------------------------------------------------------- */

export const SEA_LEVEL_PA = 101325;
const AIR_MOLAR_KG = 0.02897; // 공기 1몰의 질량(kg)
const GAS_R = 8.314; // 기체 상수 J/(mol·K)
const kelvin = (celsius) => celsius + 273.15;

/** 공기 1m³ 의 질량(kg). 이상 기체 ρ = PM/(RT): 20°C 바닷가에서 약 1.2kg, 뜨거울수록 가볍다 */
export const airDensity = (celsius, pressure = SEA_LEVEL_PA) => (pressure * AIR_MOLAR_KG) / (GAS_R * kelvin(celsius));

/** 샤를 법칙: 압력이 같을 때 기체 부피는 절대 온도에 비례한다. volume 을 fromC 에서 toC 로 데우면 몇 m³ 가 되는지 */
export const charlesVolume = (volume, fromC, toC) => (volume * kelvin(toC)) / kelvin(fromC);

/** 높이(m)에서의 기압(Pa). 공기는 약 8.4km 올라갈 때마다 e 분의 1로 묽어진다 (온도를 고르게 본 근사) */
export const pressureAt = (height) => SEA_LEVEL_PA * Math.exp(-height / 8400);

/** 풍선(부피 volume m³)이 밀어낸 바깥 공기 무게 - 안쪽 뜨거운 공기 무게 = 들어 올릴 수 있는 무게(kg) */
export const balloonLift = (volume, insideC, outsideC, pressure = SEA_LEVEL_PA) =>
  volume * (airDensity(outsideC, pressure) - airDensity(insideC, pressure));
