/* 우주 돌(유성체)이 부딪칠 때: 구덩이(크레이터) 크기, 돌의 무게, 충돌 에너지 */

import { EARTH_G } from "./astro.js";

export const MOON_G = 1.62; // m/s²
export { EARTH_G };
export const IMPACT_SPEED = 20000; // m/s. 달에 부딪치는 돌의 대표 빠르기(초속 20km)
export const ROCK_DENSITY = 3000; // kg/m³. 돌로 된 운석
const GROUND_DENSITY = 2500; // kg/m³. 부딪치는 땅
const TNT_J_PER_KG = 4.184e6; // 폭약(TNT) 1kg 이 내는 에너지(J)
export const AIR_BURN_MAX = 50; // m. 돌로 된 운석이 이보다 작으면 지구 공기 속에서 대부분 타거나 터진다 (대략값)

/**
 * 구덩이 지름(m). 과학자들이 쓰는 어림식(Collins·Melosh·Marcus 2005, 중력이 크기를 정하는 경우)을 그대로 쓴다.
 * 돌이 클수록, 빠를수록 커지고 끌어당기는 힘(중력)이 셀수록 작아진다. angle 은 땅과 이루는 각(90 = 똑바로)
 */
export function craterDiameter(size, { speed = IMPACT_SPEED, gravity = MOON_G, density = ROCK_DENSITY, angle = 90 } = {}) {
  const slant = Math.sin((angle * Math.PI) / 180) ** (1 / 3);
  const transient = 1.161 * (density / GROUND_DENSITY) ** (1 / 3) * size ** 0.78 * speed ** 0.44 * gravity ** -0.22 * slant;
  return 1.25 * transient; // 파인 구덩이 가장자리가 무너져 조금 넓어진다
}

/** 공 모양 돌의 무게(kg) */
export const impactorMass = (size, density = ROCK_DENSITY) => (density * Math.PI * size ** 3) / 6;

/** 부딪칠 때 내는 에너지(J) = ½ × 무게 × 빠르기² */
export const impactEnergy = (size, speed = IMPACT_SPEED) => 0.5 * impactorMass(size) * speed ** 2;

/** 같은 무게 폭약(TNT)보다 몇 배 센지: 빠르기만으로 정해진다 (초속 20km 면 약 48배) */
export const tntRatio = (speed = IMPACT_SPEED) => (0.5 * speed ** 2) / TNT_J_PER_KG;

/** 지구라면 공기 속에서 타거나 터져 땅에 구덩이를 못 만드는지 */
export const burnsUpInAir = (size) => size < AIR_BURN_MAX;

/** 길이 글자: 1.2m, 45m, 580m, 1.2km, 21km */
export function lengthText(m) {
  if (m < 10) return `${Number(m.toFixed(1))}m`;
  if (m < 1000) return `${Math.round(m)}m`;
  const km = m / 1000;
  return `${km < 10 ? Number(km.toFixed(1)) : Math.round(km)}km`;
}

/** 무게 글자(톤): 두 자리만 남기고 만·억 단위로 쓴다. 1.6톤, 1,600톤, 160만 톤, 16억 톤 */
export function tonText(kg) {
  const t = kg / 1000;
  const round2 = (n) => {
    const p = 10 ** Math.max(Math.floor(Math.log10(n)) - 1, -1);
    return Math.round(n / p) * p;
  };
  if (t < 10000) return `${Number(round2(t).toFixed(1)).toLocaleString("ko-KR")}톤`;
  if (t < 1e8) return `${round2(t / 1e4).toLocaleString("ko-KR")}만 톤`;
  return `${round2(t / 1e8).toLocaleString("ko-KR")}억 톤`;
}
